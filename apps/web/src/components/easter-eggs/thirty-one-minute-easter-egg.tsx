import Image from "next/image";

export function ThirtyOneMinuteEasterEgg({ run }: { run: number }) {
  return (
    <div className="thirty-one-minute-easter-egg" aria-hidden="true">
      <div
        className={`thirty-one-minute-easter-egg-character${run > 0 ? " is-active" : ""}`}
        key={run}
      >
        <Image
          className="thirty-one-minute-easter-egg-image"
          src="/easter-eggs/tulio31minutos.png"
          alt=""
          width={568}
          height={423}
          sizes="(max-width: 720px) 36vw, 14rem"
        />
      </div>
    </div>
  );
}
