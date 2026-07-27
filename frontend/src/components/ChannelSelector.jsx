/**
 * ChannelSelector — pick where a one-time code should be delivered.
 *
 * Exists because SMS to Safaricom numbers is currently undeliverable
 * (audit log #34), so users need to be able to choose email instead.
 *
 * Props:
 *   value    — "sms" | "email"
 *   onChange — called with the new value
 *   label    — optional heading text
 *   hint     — optional helper text below the buttons
 */
export default function ChannelSelector({
  value,
  onChange,
  label = "Send my code by",
  hint,
}) {
  const options = [
    { value: "sms", label: "SMS" },
    { value: "email", label: "Email" },
  ];

  return (
    <div>
      <span className="input-label block">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        className="grid grid-cols-2 gap-2"
      >
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`px-4 py-2.5 rounded-md text-sm font-medium border transition-colors ${
                selected
                  ? "bg-cobalt/20 border-cobalt text-cobalt-300"
                  : "bg-charcoal-700 border-silver-600 text-silver-400 hover:text-warmwhite"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {hint && <p className="mt-1 text-xs text-silver-500">{hint}</p>}
    </div>
  );
}
