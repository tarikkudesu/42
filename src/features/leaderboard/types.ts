export interface FilterOption {
  id: number;
  name: string;
}

export const CURSUS_OPTIONS: FilterOption[] = [
  { id: 21, name: '42cursus' },
  { id: 9, name: 'C Piscine' },
];

export const CAMPUS_OPTIONS: FilterOption[] = [
  { id: 0, name: 'All Campuses' },
  { id: 16, name: 'Khouribga' },
  { id: 21, name: 'Bengrir' },
  { id: 55, name: 'Tetouan' },
  { id: 75, name: 'Rabat' },
  { id: 1, name: 'Paris' },
  { id: 9, name: 'Lyon' },
  { id: 46, name: 'Barcelona' },
  { id: 48, name: 'Mulhouse' },
  { id: 47, name: 'Lausanne' },
  { id: 49, name: 'Istanbul' },
  { id: 51, name: 'Berlin' },
  { id: 52, name: 'Florence' },
  { id: 53, name: 'Vienna' },
  { id: 56, name: 'Prague' },
  { id: 57, name: 'London' },
  { id: 58, name: 'Porto' },
  { id: 59, name: 'Luxembourg' },
  { id: 60, name: 'Perpignan' },
  { id: 26, name: 'Tokyo' },
  { id: 22, name: 'Madrid' },
  { id: 29, name: 'Seoul' },
  { id: 30, name: 'Rome' },
  { id: 32, name: 'Yerevan' },
];

export const YEAR_OPTIONS = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027];

export const MONTH_OPTIONS: { id: number; name: string }[] = [
  { id: 1, name: 'January' },
  { id: 2, name: 'February' },
  { id: 3, name: 'March' },
  { id: 4, name: 'April' },
  { id: 5, name: 'May' },
  { id: 6, name: 'June' },
  { id: 7, name: 'July' },
  { id: 8, name: 'August' },
  { id: 9, name: 'September' },
  { id: 10, name: 'October' },
  { id: 11, name: 'November' },
  { id: 12, name: 'December' },
];
