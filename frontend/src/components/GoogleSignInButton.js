import { useEffect, useRef } from 'react';
import { Separator } from './ui/separator';

const CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;

// Google's button plus the divider under it. Renders nothing when Google
// sign-in is not configured.
export default function GoogleSignInButton({ onCredential, text, dividerLabel }) {
  const container = useRef(null);

  useEffect(() => {
    if (!CLIENT_ID) return undefined;

    const render = () => {
      if (!window.google?.accounts?.id || !container.current) return false;
      window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential });
      window.google.accounts.id.renderButton(container.current, {
        theme: 'outline',
        size: 'large',
        width: Math.min(400, container.current.offsetWidth || 400),
        text
      });
      return true;
    };

    if (render()) return undefined;

    // Google's script loads asynchronously and can arrive after this page.
    const timer = setInterval(() => render() && clearInterval(timer), 200);
    const giveUp = setTimeout(() => clearInterval(timer), 10000);
    return () => {
      clearInterval(timer);
      clearTimeout(giveUp);
    };
  }, [onCredential, text]);

  if (!CLIENT_ID) return null;

  return (
    <>
      <div ref={container} className="w-full flex justify-center" />
      <div className="relative">
        <Separator />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-surface px-2 text-xs text-muted-foreground">
          {dividerLabel}
        </span>
      </div>
    </>
  );
}
