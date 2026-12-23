export default function Field({ label, prefix, ...input }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-box">
        {prefix && <b aria-hidden="true">{prefix}</b>}
        <input autoComplete="off" {...input} />
      </span>
    </label>
  );
}

// Money and counts use a number pad on phones but stay plain text, so a wrong key is never dropped silently.
export const number = { inputMode: 'decimal', maxLength: 10 };
