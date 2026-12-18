'use client';

interface ColorFieldProps {
  id: string;
  label: string;
  note: string;
  value: string;
  swatches: readonly string[];
  onChange: (color: string) => void;
}

/** Selector de color con muestras sugeridas (`.clr`). */
export function ColorField({ id, label, note, value, swatches, onChange }: ColorFieldProps) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="clr">
        <input type="color" id={id} value={value} onChange={(e) => onChange(e.target.value)} />
        <div className="sw">
          {swatches.map((c) => (
            <button key={c} type="button" data-c={c} style={{ background: c }} className={value.toLowerCase() === c ? 'on' : ''} aria-label={`Usar ${c}`} onClick={() => onChange(c)} />
          ))}
        </div>
      </div>
      <p className="note">{note}</p>
    </div>
  );
}
