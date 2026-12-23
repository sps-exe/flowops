import { phoneDigits } from './shop.js';

// Without a number WhatsApp asks which contact to send it to.
export const openWhatsApp = (text, phone) => {
  window.open(`https://wa.me/${phoneDigits(phone)}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
};
