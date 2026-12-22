/** Public support / privacy contact (shown on legal pages). Can be overridden with VITE_SUPPORT_EMAIL. */
export const SUPPORT_EMAIL: string = import.meta.env.VITE_SUPPORT_EMAIL || 'contact@postflowpro.app';

/** Legal publisher of PostFlow Pro, exactly as on the Benin trade register (RCCM). Platform reviews check it against the site. */
export const PUBLISHER = {
  name: 'BIRIS TECH',
  owner: 'Sessi Cedric Hans Hounnou',
  registration: 'RCCM RB/COT/23 A 92264',
  address: 'Ilot 1870, Parcelle C, Quartier Yenawa-Fifadji, Cotonou, Benin',
};

/** One-sentence legal identity for the (English) legal pages. */
export const PUBLISHER_STATEMENT = `PostFlow Pro is published by ${PUBLISHER.name}, the registered trade name of ${PUBLISHER.owner}, sole proprietor, registered in Benin under number ${PUBLISHER.registration}. Address: ${PUBLISHER.address}.`;
