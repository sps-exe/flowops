// Sheets give the focus to the field with this attribute. React's own autoFocus runs before a sheet is open.
const focusFirst = (input) => {
  if (!input) return;
  input.setAttribute('autofocus', '');
  input.focus();
};

export default function Field({ label, prefix, autoFocus, ...input }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-box">
        {prefix && <b aria-hidden="true">{prefix}</b>}
        <input autoComplete="off" ref={autoFocus ? focusFirst : undefined} {...input} />
      </span>
    </label>
  );
}

// Money and counts use a number pad on phones but stay plain text, so a wrong key is never dropped silently.
export const number = { inputMode: 'decimal', maxLength: 10 };
