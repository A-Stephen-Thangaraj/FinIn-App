// Single source of truth for the Black / Titanium / Champagne Gold design system (60-30-10).
export const color = {
  obsidian: '#ECEBE6', carbon: '#F7F6F2', graphite: '#FFFFFF', blackHover: '#E2E0D8', rowAlt: '#E6E4DD',
  darkTitanium: '#2A2D34', gunmetal: '#C8C5BA', brushed: '#6E737E', satin: '#525660', lightTitanium: '#8A8F99', platinum: '#2A2D34',
  gold: '#2A2D34', goldLight: '#3A3E47', goldAntique: '#525660', goldMuted: '#8A8F99', goldDark: '#1D1F24',
  positive: '#15803D', negative: '#DC2626', warning: '#D97706', info: '#6E737E', neutral: '#6E737E',
} as const;

export const chartPalette = ['#2A2D34', '#8A8F99', '#6E737E', '#B9B6AC', '#D97706', '#A6ABB2', '#525660', '#DC2626'];

export const font = { heading: 'Manrope, sans-serif', body: 'Inter, sans-serif', mono: '"IBM Plex Mono", monospace' };

export const motion = { hover: 0.13, button: 0.18, drawer: 0.22, page: 0.28, chart: 650 };

export const layout = { sidebar: 248, sidebarCollapsed: 72, topbar: 64, radiusCard: 12, radiusButton: 8 };
