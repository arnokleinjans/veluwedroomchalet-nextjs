import { parseTemplateString } from "./templateParser";
import { isEigenNummer } from "./voyandoKern";

export const STANDAARD_WHATSAPP_TEKST =
    "Hoi @voornaam, morgen komen jullie naar het Veluwe Droomchalet. Alles voor jullie verblijf staat in de app: inchecken, wifi en tips voor de omgeving. @link Tot morgen!";

export function telefoonVan(booking: any, eigenNummer?: string): string {
    const bruikbaar = (t: any) => { const s = String(t || "").trim(); return /\d/.test(s) && !isEigenNummer(s, eigenNummer) ? s : ""; };
    return bruikbaar(booking?.nachtregistratie?.telefoon) || bruikbaar(booking?.voyando?.telefoon);
}

// Internationaal nummer zonder +, zoals wa.me het wil. Een buitenlands nummer zonder
// landcode (0151… van een Duitse gast) is niet te raden: dan geen nummer.
export function waNummer(tel: string): string {
    const ruw = String(tel || "").trim();
    const cijfers = ruw.replace(/\D/g, "");
    if (!cijfers) return "";
    let nummer: string;
    if (ruw.startsWith("+")) nummer = cijfers;
    else if (cijfers.startsWith("00")) nummer = cijfers.slice(2);
    else if (/^06\d{8}$/.test(cijfers)) nummer = "31" + cijfers.slice(1);
    else if (cijfers.startsWith("0")) return "";
    else nummer = cijfers;
    return nummer.length >= 8 && nummer.length <= 15 ? nummer : "";
}

// Tekst in de taal van de gast; ontbreekt die vertaling, dan Engels, en voor een Nederlandse gast of zonder vertalingen Nederlands.
export function whatsappSjabloon(taal: string | undefined, nl: string, vertaald: Record<string, string>): string {
    const basis = nl.trim() || STANDAARD_WHATSAPP_TEKST;
    if (!taal || taal === "nl") return basis;
    return vertaald[taal]?.trim() || vertaald.en?.trim() || basis;
}

export function berichtTekst(booking: any, sjabloon: string, link: string): string {
    const voornaam = String(booking?.guestName || "").trim().split(/\s+/)[0] || "";
    const metEigen = sjabloon.replace(/@voornaam/gi, voornaam).replace(/@link/gi, link);
    return parseTemplateString(metEigen, booking);
}

// Op een computer opent whatsapp:// de app direct, zonder de tussenpagina van wa.me.
export function waUrl(nummer: string, tekst: string, rechtstreeks = false): string {
    const t = encodeURIComponent(tekst);
    if (rechtstreeks) return `whatsapp://send?${nummer ? `phone=${nummer}&` : ""}text=${t}`;
    return `https://wa.me/${nummer}?text=${t}`;
}
