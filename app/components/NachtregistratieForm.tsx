"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { t } from "../utils/translations";
import { berekenNachten, TARIEF_EERSTE_NACHT, TARIEF_VOLGENDE_NACHT, formatBedrag, formatDatumNL } from "../utils/toeristenbelasting";
import type { NachtregistratieData } from "../context/BookingContext";

type Props = {
    bookingId: string;
    guestName: string;
    checkIn: string;
    checkOut: string;
    lang: string;
    registratie?: NachtregistratieData | null;
    voorinvulling?: { aantalPersonen: number; telefoon: string; email: string };
};

const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "12px",
    borderRadius: "10px",
    border: "1px solid #d5d0c4",
    fontSize: "1rem",
    fontFamily: "inherit",
    backgroundColor: "white",
};

const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "0.9rem",
    fontWeight: 700,
    color: "var(--text-primary, #2C3E2D)",
    marginBottom: "6px",
};

export default function NachtregistratieForm({ bookingId, guestName, checkIn, checkOut, lang, registratie, voorinvulling }: Props) {
    const [reg, setReg] = useState<NachtregistratieData | null>(registratie || null);
    const akkoordNodig = !!registratie && registratie.status !== "verstuurd" && !registratie.akkoordOp;
    const [locked, setLocked] = useState(!!registratie && !akkoordNodig);
    const [betaalwijze, setBetaalwijze] = useState<string>(registratie?.betaalwijze || "");
    const [huurderNaam, setHuurderNaam] = useState(registratie?.huurderNaam || guestName);
    const [adres, setAdres] = useState(registratie?.adres || "");
    const [postcode, setPostcode] = useState(registratie?.postcode || "");
    const [woonplaats, setWoonplaats] = useState(registratie?.woonplaats || "");
    const [telefoon, setTelefoon] = useState(registratie?.telefoon || voorinvulling?.telefoon || "");
    const [email, setEmail] = useState(registratie?.email || voorinvulling?.email || "");
    const [aantalPersonen, setAantalPersonen] = useState(registratie?.aantalPersonen ? String(registratie.aantalPersonen) : voorinvulling?.aantalPersonen ? String(voorinvulling.aantalPersonen) : "");
    const [akkoordRecreatief, setAkkoordRecreatief] = useState(!!registratie?.akkoordOp);
    const [akkoordVoorwaarden, setAkkoordVoorwaarden] = useState(!!registratie?.akkoordOp);
    const [popup, setPopup] = useState<{ soort: "rules" | "conditions"; html?: string; fout?: boolean } | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState("");
    const [justSaved, setJustSaved] = useState(false);

    const verstuurd = reg?.status === "verstuurd";
    const aankomst = reg?.aankomst || checkIn;
    const vertrek = reg?.vertrek || checkOut;
    const nachten = berekenNachten(aankomst, vertrek);
    const bedrag = reg?.bedrag ?? (nachten === 0 ? 0 : TARIEF_EERSTE_NACHT + (nachten - 1) * TARIEF_VOLGENDE_NACHT);

    const disabled = locked || isSaving;

    const handleSave = async () => {
        setError("");
        if (!betaalwijze) { setError(t("nr_err_betaalwijze", lang)); return; }
        if (!huurderNaam.trim() || !adres.trim() || !postcode.trim() || !woonplaats.trim() || !telefoon.trim()) { setError(t("nr_err_verplicht", lang)); return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError(t("nr_err_email", lang)); return; }
        const personen = parseInt(aantalPersonen, 10);
        if (!Number.isInteger(personen) || personen < 1) { setError(t("nr_err_personen", lang)); return; }
        if (!akkoordRecreatief || !akkoordVoorwaarden) { setError(t("nr_err_akkoord", lang)); return; }

        setIsSaving(true);
        try {
            const res = await fetch("/api/nachtregistratie", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId, betaalwijze, huurderNaam, adres, postcode, woonplaats, telefoon, email, aantalPersonen: personen, akkoordRecreatief, akkoordVoorwaarden }),
            });
            const data = await res.json();
            if (!res.ok) {
                setError(data.error || t("nr_err_opslaan", lang));
            } else {
                setReg(data.nachtregistratie);
                setLocked(true);
                setJustSaved(true);
            }
        } catch {
            setError(t("nr_err_opslaan", lang));
        }
        setIsSaving(false);
    };

    const openTekst = async (soort: "rules" | "conditions") => {
        setPopup({ soort });
        try {
            const res = await fetch(`/api/voorwaarden?soort=${soort}&taal=${encodeURIComponent(lang)}`);
            const data = await res.json();
            setPopup(p => p?.soort === soort ? (res.ok && data.html ? { soort, html: data.html } : { soort, fout: true }) : p);
        } catch {
            setPopup(p => p?.soort === soort ? { soort, fout: true } : p);
        }
    };

    const voyandoTaal = ["nl", "en", "de", "fr", "it"].includes(lang) ? lang : "nl";
    const voyandoDatum = (iso: string) => iso.split("-").reverse().join("-");
    const boekingspagina = `https://boeken.veluwedroomchalet.nl/${voyandoTaal}/book/?checkin=${voyandoDatum(checkIn)}&checkout=${voyandoDatum(checkOut)}&adults=2&kids=0&babies=0&pets=0`;
    const linkStijl: React.CSSProperties = { color: "var(--primary-color, #4A5D23)", textDecoration: "underline", background: "none", border: "none", padding: 0, font: "inherit", cursor: "pointer", pointerEvents: "auto" };

    const voorwaardenZin = t("nr_akkoord_voorwaarden", lang).split(/(\{privacy\}|\{huisregels\}|\{voorwaarden\})/).map((deel, i) => {
        if (deel === "{privacy}") return <a key={i} href={`https://boeken.veluwedroomchalet.nl/${voyandoTaal}/privacy/`} target="_blank" rel="noopener noreferrer" style={linkStijl}>{t("nr_privacy", lang)}</a>;
        if (deel === "{huisregels}") return <button key={i} type="button" onClick={e => { e.preventDefault(); openTekst("rules"); }} style={linkStijl}>{t("nr_huisregels", lang)}</button>;
        if (deel === "{voorwaarden}") return <button key={i} type="button" onClick={e => { e.preventDefault(); openTekst("conditions"); }} style={linkStijl}>{t("nr_voorwaarden", lang)}</button>;
        return deel;
    });

    return (
        <div className="card card-glass" style={{ display: "block", padding: "28px", maxWidth: "560px", margin: "0 auto", opacity: 1 }}>
            <h2 style={{ fontFamily: "var(--font-lora), 'Lora', serif", fontSize: "1.5rem", color: "var(--primary-color, #4A5D23)", marginBottom: "6px" }}>
                {t("nr_titel", lang)}
            </h2>
            <p style={{ fontSize: "0.92rem", color: "#666", marginBottom: "20px", lineHeight: 1.5 }}>
                {t("nr_intro", lang)}
            </p>

            {verstuurd && (
                <div style={{ backgroundColor: "#eef4e8", border: "1px solid #4A5D23", borderRadius: "10px", padding: "14px", marginBottom: "20px", fontSize: "0.92rem", color: "#2C3E2D" }}>
                    ✅ {t("nr_verstuurd_melding", lang)}
                </div>
            )}
            {akkoordNodig && !reg?.akkoordOp && !locked && (
                <div style={{ backgroundColor: "#fdf6e3", border: "1px solid #e0c97a", borderRadius: "10px", padding: "14px", marginBottom: "20px", fontSize: "0.92rem", color: "#2C3E2D" }}>
                    {t("nr_akkoord_nodig", lang)}
                </div>
            )}
            {locked && !verstuurd && (
                <div style={{ backgroundColor: "#eef4e8", border: "1px solid #b8c9a3", borderRadius: "10px", padding: "14px", marginBottom: "20px", fontSize: "0.92rem", color: "#2C3E2D" }}>
                    ✅ {justSaved ? t("nr_opgeslagen_melding", lang) : t("nr_al_ingevuld_melding", lang)}
                </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", opacity: locked ? 0.55 : 1, transition: "opacity 0.2s", pointerEvents: disabled ? "none" : "auto" }}>
                {/* Betaalkeuze */}
                <div style={{ backgroundColor: "#faf8f2", border: "1px solid #e5e0d4", borderRadius: "10px", padding: "14px" }}>
                    <span style={{ ...labelStyle, marginBottom: "10px" }}>{t("nr_betaalvraag", lang)} *</span>
                    <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", marginBottom: "8px", cursor: "pointer", fontSize: "0.92rem" }}>
                        <input type="radio" name="betaalwijze" checked={betaalwijze === "receptie"} onChange={() => setBetaalwijze("receptie")} disabled={disabled} style={{ marginTop: "3px" }} />
                        <span>{t("nr_betaal_receptie", lang)}</span>
                    </label>
                    <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", cursor: "pointer", fontSize: "0.92rem" }}>
                        <input type="radio" name="betaalwijze" checked={betaalwijze === "overmaken"} onChange={() => setBetaalwijze("overmaken")} disabled={disabled} style={{ marginTop: "3px" }} />
                        <span>{t("nr_betaal_overmaken", lang)}</span>
                    </label>
                </div>

                {/* Automatisch ingevulde datums */}
                <div style={{ display: "flex", gap: "12px" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <label style={labelStyle}>{t("nr_aankomst", lang)}</label>
                        <input type="text" value={formatDatumNL(aankomst)} readOnly style={{ ...inputStyle, backgroundColor: "#f2efe8", color: "#666" }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <label style={labelStyle}>{t("nr_vertrek", lang)}</label>
                        <input type="text" value={formatDatumNL(vertrek)} readOnly style={{ ...inputStyle, backgroundColor: "#f2efe8", color: "#666" }} />
                    </div>
                </div>

                <div>
                    <label style={labelStyle}>{t("nr_naam", lang)} *</label>
                    <input type="text" value={huurderNaam} onChange={e => setHuurderNaam(e.target.value)} disabled={disabled} style={inputStyle} autoComplete="name" />
                </div>
                <div>
                    <label style={labelStyle}>{t("nr_adres", lang)} *</label>
                    <input type="text" value={adres} onChange={e => setAdres(e.target.value)} disabled={disabled} style={inputStyle} autoComplete="street-address" placeholder={t("nr_adres_hint", lang)} />
                </div>
                <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 120px", minWidth: 0 }}>
                        <label style={labelStyle}>{t("nr_postcode", lang)} *</label>
                        <input type="text" value={postcode} onChange={e => setPostcode(e.target.value)} disabled={disabled} style={inputStyle} autoComplete="postal-code" />
                    </div>
                    <div style={{ flex: "1 1 180px", minWidth: 0 }}>
                        <label style={labelStyle}>{t("nr_woonplaats", lang)} *</label>
                        <input type="text" value={woonplaats} onChange={e => setWoonplaats(e.target.value)} disabled={disabled} style={inputStyle} autoComplete="address-level2" />
                    </div>
                </div>
                <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 180px", minWidth: 0 }}>
                        <label style={labelStyle}>{t("nr_telefoon", lang)} *</label>
                        <input type="tel" value={telefoon} onChange={e => setTelefoon(e.target.value)} disabled={disabled} style={inputStyle} autoComplete="tel" />
                    </div>
                    <div style={{ flex: "1 1 120px", minWidth: 0 }}>
                        <label style={labelStyle}>{t("nr_personen", lang)} *</label>
                        <input type="number" min={1} max={20} value={aantalPersonen} onChange={e => setAantalPersonen(e.target.value)} disabled={disabled} style={inputStyle} />
                    </div>
                </div>
                <div>
                    <label style={labelStyle}>{t("nr_email", lang)} *</label>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} disabled={disabled} style={inputStyle} autoComplete="email" />
                </div>
            </div>

            {/* Kostenberekening */}
            <div style={{ marginTop: "20px", backgroundColor: "#faf8f2", border: "1px solid #e5e0d4", borderRadius: "10px", padding: "14px", fontSize: "0.9rem", color: "#444" }}>
                <strong style={{ display: "block", marginBottom: "6px", color: "var(--primary-color, #4A5D23)" }}>{t("nr_kosten_titel", lang)}</strong>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>{t("nr_kosten_eerste", lang)}</span><span>{formatBedrag(TARIEF_EERSTE_NACHT)}</span>
                </div>
                {nachten > 1 && (
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>{nachten - 1} × {t("nr_kosten_volgende", lang)}</span><span>{formatBedrag((nachten - 1) * TARIEF_VOLGENDE_NACHT)}</span>
                    </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #ddd", marginTop: "6px", paddingTop: "6px", fontWeight: 700 }}>
                    <span>{t("nr_kosten_totaal", lang)} ({nachten} {t("nr_nachten", lang)})</span><span>{formatBedrag(bedrag)}</span>
                </div>
            </div>

            {!(verstuurd && !reg?.akkoordOp) && <div style={{ marginTop: "20px", display: "flex", flexDirection: "column", gap: "12px", fontSize: "0.92rem", color: "#2C3E2D", lineHeight: 1.45 }}>
                <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", cursor: disabled ? "default" : "pointer", opacity: locked ? 0.7 : 1 }}>
                    <input type="checkbox" checked={akkoordRecreatief} onChange={e => setAkkoordRecreatief(e.target.checked)} disabled={disabled} style={{ marginTop: "3px", width: "18px", height: "18px", flexShrink: 0 }} />
                    <span>{t("nr_akkoord_recreatief", lang)} *</span>
                </label>
                <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", cursor: disabled ? "default" : "pointer", opacity: locked ? 0.7 : 1 }}>
                    <input type="checkbox" checked={akkoordVoorwaarden} onChange={e => setAkkoordVoorwaarden(e.target.checked)} disabled={disabled} style={{ marginTop: "3px", width: "18px", height: "18px", flexShrink: 0 }} />
                    <span>{voorwaardenZin} *</span>
                </label>
            </div>}

            {popup && typeof document !== "undefined" && createPortal(
                <div onClick={() => setPopup(null)} style={{ position: "fixed", inset: 0, zIndex: 10050, backgroundColor: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
                    <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" style={{ backgroundColor: "white", borderRadius: "14px", maxWidth: "720px", width: "100%", maxHeight: "85dvh", display: "flex", flexDirection: "column", overflow: "hidden", fontFamily: "'Nunito', sans-serif" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 18px", borderBottom: "1px solid #eee" }}>
                            <strong style={{ fontFamily: "var(--font-lora), 'Lora', serif", fontSize: "1.15rem", color: "var(--primary-color, #4A5D23)" }}>
                                {t(popup.soort === "rules" ? "nr_huisregels" : "nr_voorwaarden", lang)}
                            </strong>
                            <button type="button" onClick={() => setPopup(null)} aria-label={t("nr_sluiten", lang)} style={{ background: "none", border: "none", fontSize: "1.4rem", cursor: "pointer", color: "#666" }}>×</button>
                        </div>
                        <div className="nr-voorwaarden-tekst" style={{ padding: "16px 18px", overflowY: "auto", fontSize: "0.92rem", color: "#333", lineHeight: 1.5 }}>
                            {popup.html ? (
                                <div dangerouslySetInnerHTML={{ __html: popup.html }} />
                            ) : popup.fout ? (
                                <p>{t("nr_tekst_mislukt", lang)} <a href={boekingspagina} target="_blank" rel="noopener noreferrer" style={linkStijl}>{t("nr_tekst_link", lang)}</a></p>
                            ) : (
                                <p>{t("nr_tekst_laden", lang)}</p>
                            )}
                        </div>
                        <div style={{ padding: "12px 18px", borderTop: "1px solid #eee", textAlign: "right" }}>
                            <button type="button" onClick={() => setPopup(null)} style={{ backgroundColor: "var(--primary-color, #4A5D23)", color: "white", border: "none", borderRadius: "10px", padding: "10px 20px", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                                {t("nr_sluiten", lang)}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {error && (
                <div style={{ marginTop: "16px", backgroundColor: "#fdecea", border: "1px solid #e6b3ac", borderRadius: "10px", padding: "12px", fontSize: "0.9rem", color: "#b3362a" }}>
                    {error}
                </div>
            )}

            <div style={{ marginTop: "20px", display: "flex", gap: "12px" }}>
                {!locked && (
                    <button onClick={handleSave} disabled={isSaving} style={{ flex: 1, backgroundColor: "var(--primary-color, #4A5D23)", color: "white", border: "none", borderRadius: "12px", padding: "14px", fontSize: "1rem", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                        {isSaving ? t("nr_bezig", lang) : t("nr_opslaan", lang)}
                    </button>
                )}
                {locked && !verstuurd && (
                    <button onClick={() => { setLocked(false); setJustSaved(false); }} style={{ flex: 1, backgroundColor: "white", color: "var(--primary-color, #4A5D23)", border: "2px solid var(--primary-color, #4A5D23)", borderRadius: "12px", padding: "14px", fontSize: "1rem", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                        {t("nr_aanpassen", lang)}
                    </button>
                )}
            </div>
        </div>
    );
}
