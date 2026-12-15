import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getServerVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch('/api/push/public-key');
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.publicKey === 'string' ? data.publicKey : null;
  } catch (error) {
    console.warn('Could not load VAPID public key:', error);
    return null;
  }
}

export async function subscribeUserToPush(userId: string) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js');

    if (registration.active) {
      registration.active.postMessage({ type: 'SET_USER_ID', userId });
    } else {
      registration.installing?.addEventListener('statechange', (e: any) => {
        if (e.target.state === 'activated') {
          registration.active?.postMessage({ type: 'SET_USER_ID', userId });
        }
      });
    }

    const publicKey = await getServerVapidPublicKey();
    if (!publicKey) return null;

    const existingSub = await registration.pushManager.getSubscription();
    const subscription =
      existingSub ||
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      }));

    const userRef = doc(db, 'profiles', userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      const data = userSnap.data();
      const currentSubs = Array.isArray(data.pushSubscriptions) ? data.pushSubscriptions : [];
      const subJson = subscription.toJSON();
      const alreadyExists = currentSubs.some((s: any) => s?.endpoint === subJson.endpoint);

      if (!alreadyExists) {
        await updateDoc(userRef, {
          pushSubscriptions: [...currentSubs.slice(-4), subJson],
        });
      }
    }

    return subscription;
  } catch (error) {
    console.warn('Web Push subscription unavailable:', error);
    return null;
  }
}

export async function sendPushToUser(
  recipientId: string,
  title: string,
  body: string,
  _senderEmail?: string,
  type: 'message' | 'call' = 'message',
  chatId?: string
) {
  try {
    const recipientSnap = await getDoc(doc(db, 'profiles', recipientId));
    if (!recipientSnap.exists()) return;

    const subscriptions = recipientSnap.data()?.pushSubscriptions;
    if (!Array.isArray(subscriptions) || subscriptions.length === 0) return;

    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return;

    await fetch('/api/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        subscriptions,
        title,
        body,
        type,
        chatId,
      }),
    });
  } catch (error) {
    console.warn('Failed to send background push:', error);
  }
}
