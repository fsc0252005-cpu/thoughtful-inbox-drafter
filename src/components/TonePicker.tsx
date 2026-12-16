import { TONES, type ToneId } from "@/lib/tones";

export function TonePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: ToneId;
  onChange: (tone: ToneId) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Tom da resposta" className="flex flex-wrap gap-2">
      {TONES.map((tone) => {
        const selected = tone.id === value;
        return (
          <button
            key={tone.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(tone.id)}
            className={
              selected
                ? "rounded-full bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60"
                : "rounded-full border bg-card px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-60"
            }
          >
            {tone.label}
          </button>
        );
      })}
    </div>
  );
}
