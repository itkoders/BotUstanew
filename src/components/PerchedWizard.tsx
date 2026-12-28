import harryWizardImg from '../assets/images/harry_wizard_cutout.png';
import snowyOwlImg from '../assets/images/snowy_owl_cutout.png';
import type { HogwartsHouseId } from '../lib/houseTheme';

const HOUSE_AURA: Record<HogwartsHouseId, string> = {
  gryffindor: 'rgba(245, 197, 66, 0.34)',
  slytherin: 'rgba(52, 211, 153, 0.34)',
  ravenclaw: 'rgba(96, 165, 250, 0.34)',
  hufflepuff: 'rgba(251, 191, 36, 0.34)',
};

/**
 * Generated 3D young wizard cutout sitting playfully on top of the primary button.
 * Emits a subtle enchanted aura tinted to the active Hogwarts house.
 */
export function PerchedWizard({
  house = 'gryffindor',
  className = '',
}: {
  house?: HogwartsHouseId;
  className?: string;
}) {
  const glow = HOUSE_AURA[house] || HOUSE_AURA.gryffindor;
  return (
    <div
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <div className="relative flex items-end justify-center">
        <span
          className="absolute bottom-4 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full blur-xl opacity-80 animate-pulse"
          style={{ backgroundColor: glow }}
        />
        <img
          src={harryWizardImg}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          className="relative h-[86px] sm:h-[94px] w-auto object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]"
        />
      </div>
    </div>
  );
}

/**
 * Generated 3D snowy owl cutout (holding a wax-sealed scroll) perched on the Sorting Quiz button.
 */
export function PerchedOwl({ className = '' }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <div className="relative flex items-end justify-center">
        <span className="absolute bottom-3 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full blur-lg bg-[#F5E6B8]/25 animate-pulse" />
        <img
          src={snowyOwlImg}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          className="relative h-[60px] sm:h-[66px] w-auto object-contain drop-shadow-[0_5px_10px_rgba(0,0,0,0.65)]"
        />
      </div>
    </div>
  );
}
