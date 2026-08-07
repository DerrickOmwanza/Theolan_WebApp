import { forwardRef, useState } from "react";

/**
 * PasswordInput — a password field with a show/hide toggle.
 *
 * WHY: a masked field gives the customer no way to check what they typed. On a
 * phone keyboard, with a rule like "min 8 chars, uppercase, lowercase, digit",
 * that is the difference between signing up and giving up — and a mistyped
 * password at signup becomes a locked-out customer and a support call.
 *
 * Used by every password field in the app (login, signup, reset, admin
 * activation, profile, security). Do not hand-roll another one: the details
 * below are easy to get wrong and each has a real failure attached.
 *
 * Props: everything an <input> takes. Spread `register("password")` straight in
 * — the ref is forwarded, so React Hook Form works normally:
 *
 *     <PasswordInput id="password" {...register("password")} />
 */
const PasswordInput = forwardRef(function PasswordInput(
  { className = "", autoComplete = "current-password", ...props },
  ref
) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        ref={ref}
        // Toggling `type` is what reveals the value. Note this also hands the
        // field to the browser as a text input while visible, which is why the
        // toggle always starts closed and is never persisted.
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        // pr-12 reserves room for the button. Without it the typed password
        // runs underneath the icon and the end of a long password is unreadable
        // — which defeats the entire point of the toggle.
        className={`input-field pr-12 ${className}`}
        {...props}
      />

      <button
        // MUST be type="button". A <button> inside a <form> defaults to
        // type="submit", so without this, revealing the password submits the
        // login form instead.
        type="button"
        onClick={() => setVisible((v) => !v)}
        // Announces state to screen readers; the label changes with it so the
        // control is never ambiguous.
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        // Not a form control, so it must not be dragged along by validation or
        // disabled styling — it stays usable even when the field has an error.
        className="absolute inset-y-0 right-0 flex items-center justify-center
                   w-12 text-silver-500 hover:text-warmwhite
                   focus-visible:outline focus-visible:outline-2
                   focus-visible:outline-cobalt rounded-r-md
                   transition-colors duration-200"
      >
        {visible ? (
          // Eye with a slash — "currently visible, click to hide"
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
            <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
            <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
            <line x1="2" y1="2" x2="22" y2="22" />
          </svg>
        ) : (
          // Plain eye — "currently hidden, click to show"
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
});

export default PasswordInput;
