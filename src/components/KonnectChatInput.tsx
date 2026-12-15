import React, { useEffect, useRef } from 'react';
import { KonnectText, splitKonnectTokens } from './AppLogo';

interface KonnectChatInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSubmit: () => void;
  onPasteImage?: (file: File) => Promise<void> | void;
  placeholder: string;
  className?: string;
  placeholderClassName?: string;
}

function serializeEditor(root: HTMLElement): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.textContent || '').replace(/\u200B/g, '');
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.dataset.konnectToken) {
        out += el.dataset.konnectToken;
        return;
      }
      if (el.tagName === 'BR') {
        out += ' ';
        return;
      }
      el.childNodes.forEach(walk);
    }
  };
  root.childNodes.forEach(walk);
  return out;
}

function getLogicalCaretOffset(root: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer)) return null;

  let offset = 0;
  let found = false;

  const walk = (node: Node) => {
    if (found) return;
    if (node === range.startContainer) {
      if (node.nodeType === Node.TEXT_NODE) {
        const prefix = (node.textContent || '').slice(0, range.startOffset).replace(/\u200B/g, '');
        offset += prefix.length;
      } else {
        const children = Array.from(node.childNodes);
        for (let i = 0; i < Math.min(range.startOffset, children.length); i++) {
          offset += serializeNodeLength(children[i]);
        }
      }
      found = true;
      return;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      offset += (node.textContent || '').replace(/\u200B/g, '').length;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.dataset.konnectToken) {
        offset += el.dataset.konnectToken.length;
      } else {
        for (const child of Array.from(el.childNodes)) {
          walk(child);
          if (found) return;
        }
      }
    }
  };

  walk(root);
  return found ? offset : null;
}

function serializeNodeLength(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '').replace(/\u200B/g, '').length;
  }
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as HTMLElement;
    if (el.dataset.konnectToken) return el.dataset.konnectToken.length;
    let total = 0;
    el.childNodes.forEach((c) => {
      total += serializeNodeLength(c);
    });
    return total;
  }
  return 0;
}

function restoreLogicalCaretOffset(root: HTMLElement, targetOffset: number) {
  const sel = window.getSelection();
  if (!sel) return;

  let remaining = Math.max(0, targetOffset);
  const range = document.createRange();
  const children = Array.from(root.childNodes);

  if (children.length === 0) {
    range.setStart(root, 0);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    return;
  }

  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.textContent || '';
      const cleanLen = raw.replace(/\u200B/g, '').length;
      if (remaining <= cleanLen) {
        // Map clean character offset to raw string index accounting for ZWSP
        let cleanSeen = 0;
        let rawPos = 0;
        while (rawPos < raw.length && cleanSeen < remaining) {
          if (raw[rawPos] !== '\u200B') cleanSeen++;
          rawPos++;
        }
        // If positioned at start of a ZWSP-only trailing node right after an img, skip past ZWSP so typing appends cleanly
        if (raw === '\u200B' && remaining === 0) {
          rawPos = 1;
        }
        range.setStart(node, rawPos);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= cleanLen;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const tokenLen = el.dataset.konnectToken?.length || 0;
      if (remaining <= tokenLen) {
        const nextNode = children[i + 1];
        if (nextNode && nextNode.nodeType === Node.TEXT_NODE) {
          const nextRaw = nextNode.textContent || '';
          range.setStart(nextNode, nextRaw.startsWith('\u200B') ? 1 : 0);
        } else {
          range.setStart(root, i + 1);
        }
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= tokenLen;
    }
  }

  const last = children[children.length - 1];
  if (last.nodeType === Node.TEXT_NODE) {
    range.setStart(last, (last.textContent || '').length);
  } else {
    range.setStart(root, children.length);
  }
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function renderTokensToDom(root: HTMLElement, text: string) {
  const tokens = splitKonnectTokens(text);
  const frag = document.createDocumentFragment();

  tokens.forEach((tok, idx) => {
    if (tok.type === 'konnect') {
      const img = document.createElement('img');
      img.src = '/konnect-logo.png';
      img.alt = tok.value;
      img.draggable = false;
      img.contentEditable = 'false';
      img.dataset.konnectToken = tok.value;
      img.className =
        'inline-block h-[1.2em] w-auto align-[-0.22em] mx-0.5 object-contain select-none pointer-events-none';
      frag.appendChild(img);

      // Ensure caret always has a text anchor after the last logo chip
      const next = tokens[idx + 1];
      if (!next || next.type === 'konnect') {
        frag.appendChild(document.createTextNode('\u200B'));
      }
    } else {
      frag.appendChild(document.createTextNode(tok.value));
    }
  });

  root.innerHTML = '';
  root.appendChild(frag);
}

export function KonnectChatInput({
  value,
  onChange,
  onSubmit,
  onPasteImage,
  placeholder,
  className = '',
  placeholderClassName = '',
}: KonnectChatInputProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastSyncedValueRef = useRef<string>('');
  const isComposingRef = useRef(false);

  // Sync external value updates (clear on send, emoji picker insert, edit message)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === lastSyncedValueRef.current && serializeEditor(el) === value) return;

    const wasFocused = document.activeElement === el;
    const caret = wasFocused ? getLogicalCaretOffset(el) : null;
    lastSyncedValueRef.current = value;

    if (!value) {
      el.innerHTML = '';
    } else {
      renderTokensToDom(el, value);
      if (wasFocused) {
        restoreLogicalCaretOffset(el, caret !== null ? caret : value.length);
      }
    }
  }, [value]);

  const syncDomTokensAndEmit = () => {
    const el = editorRef.current;
    if (!el) return;

    const rawText = serializeEditor(el);
    lastSyncedValueRef.current = rawText;

    // Check whether existing DOM chip count matches splitKonnectTokens
    const expectedTokens = splitKonnectTokens(rawText);
    const expectedLogoCount = expectedTokens.filter((t) => t.type === 'konnect').length;
    const currentLogoCount = el.querySelectorAll('img[data-konnect-token]').length;
    const hasExtraElements = Array.from<Node>(el.childNodes).some(
      (n) => n.nodeType === Node.ELEMENT_NODE && !(n as HTMLElement).dataset.konnectToken
    );

    if (expectedLogoCount !== currentLogoCount || hasExtraElements) {
      const caretOffset = getLogicalCaretOffset(el);
      if (!rawText) {
        el.innerHTML = '';
      } else {
        renderTokensToDom(el, rawText);
        if (caretOffset !== null) {
          restoreLogicalCaretOffset(el, caretOffset);
        }
      }
    }

    onChange(rawText);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
      return;
    }

    // Smooth single-backspace deletion of a preceding Konnect logo chip
    if (e.key === 'Backspace') {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || !sel.isCollapsed || sel.rangeCount === 0) return;

      const range = sel.getRangeAt(0);
      if (!el.contains(range.startContainer)) return;

      let prevLogo: HTMLElement | null = null;
      if (range.startContainer === el && range.startOffset > 0) {
        const candidate = el.childNodes[range.startOffset - 1] as HTMLElement | undefined;
        if (candidate?.dataset?.konnectToken) prevLogo = candidate;
      } else if (range.startContainer.nodeType === Node.TEXT_NODE) {
        const txt = range.startContainer.textContent || '';
        const beforeCaret = txt.slice(0, range.startOffset).replace(/\u200B/g, '');
        if (beforeCaret.length === 0) {
          const prev = range.startContainer.previousSibling as HTMLElement | null;
          if (prev?.dataset?.konnectToken) prevLogo = prev;
        }
      }

      if (prevLogo) {
        e.preventDefault();
        const caret = getLogicalCaretOffset(el);
        const tokenLen = prevLogo.dataset.konnectToken?.length || 0;
        prevLogo.remove();
        const updated = serializeEditor(el);
        lastSyncedValueRef.current = updated;
        renderTokensToDom(el, updated);
        if (caret !== null) {
          restoreLogicalCaretOffset(el, Math.max(0, caret - tokenLen));
        }
        onChange(updated);
      }
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (items && onPasteImage) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            await onPasteImage(file);
            return;
          }
        }
      }
    }

    e.preventDefault();
    const plain = (e.clipboardData?.getData('text/plain') || '').replace(/\r?\n/g, ' ');
    if (!plain) return;

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(plain);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    syncDomTokensAndEmit();
  };

  return (
    <div className="relative flex-1 min-w-0 flex items-center">
      {!value && (
        <span
          className={`pointer-events-none select-none absolute left-10 right-3 truncate text-[13px] ${placeholderClassName}`}
        >
          <KonnectText text={placeholder} />
        </span>
      )}
      <div
        ref={editorRef}
        role="textbox"
        aria-label={placeholder}
        contentEditable
        suppressContentEditableWarning
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={() => {
          isComposingRef.current = false;
          syncDomTokensAndEmit();
        }}
        onInput={() => {
          if (!isComposingRef.current) {
            syncDomTokensAndEmit();
          }
        }}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        className={`whitespace-nowrap overflow-x-auto scrollbar-none min-h-[42px] leading-[1.45] ${className}`}
      />
    </div>
  );
}
