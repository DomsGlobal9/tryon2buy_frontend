// The B2B portal's top-bar links, shared by Catalog, Add product and the fitting screen.
import { KIOSK_ENABLED } from '../../config';

export const B2B_LINKS = [
  { to: '/vendor/catalog', label: 'Catalog' },
  { to: '/vendor/upload', label: 'Upload' },
  { to: '/vendor/kiosk', label: 'Kiosk' },
].filter(l => KIOSK_ENABLED || l.to !== '/vendor/kiosk');
