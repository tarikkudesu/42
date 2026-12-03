import type { PrayerTimeEntry, SalahCalculationMethod } from '../../shared/ipc/channels';

export interface NextPrayerSummary {
  next: PrayerTimeEntry | null;
  remainingMs: number;
}

export const SALAH_METHODS: { id: SalahCalculationMethod; label: string }[] = [
  { id: 3, label: 'Muslim World League (MWL)' },
  { id: 2, label: 'Islamic Society of North America (ISNA)' },
  { id: 4, label: 'Umm Al-Qura University, Makkah' },
  { id: 5, label: 'Egyptian General Authority of Survey' },
  { id: 12, label: 'Union Organization Islamic de France (UOIF)' },
  { id: 13, label: 'Diyanet İşleri Başkanlığı, Turkey' },
  { id: 15, label: 'Moonsighting Committee Worldwide' },
];
