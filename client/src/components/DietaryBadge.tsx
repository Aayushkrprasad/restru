export function DietaryBadge({
  dietary,
  showLabel = false,
}: {
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG';
  showLabel?: boolean;
}) {
  const styles = {
    VEG: { border: 'border-emerald-600', dot: 'bg-emerald-600', label: 'Veg' },
    VEGAN: { border: 'border-lime-600', dot: 'bg-lime-600', label: 'Vegan' },
    EGG: { border: 'border-amber-600', dot: 'bg-amber-600', label: 'Egg' },
    NON_VEG: { border: 'border-rose-600', dot: 'bg-rose-600', label: 'Non-Veg' },
  }[dietary];

  return (
    <span className="inline-flex items-center gap-1.5" title={styles.label}>
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] bg-white dark:bg-[#0e1714] ${styles.border}`}
      >
        <span className={`h-2 w-2 rounded-full ${styles.dot}`} />
      </span>
      {showLabel && (
        <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-900/65 dark:text-white/60">
          {styles.label}
        </span>
      )}
    </span>
  );
}
