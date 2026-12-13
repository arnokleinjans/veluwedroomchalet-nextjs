"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import {
    updateGeneralInfo, addBooking, updateBooking, removeBooking, fetchAdminData,
    updateInsights, updateVideos, updateOmgevingWithAi,
    updateChatbotContext, updateTranslationsVoorTaal, updateExpiredPageContent,
    verifyAdminPin, checkBeheerSessie, logoutBeheer, leesWhatsappHerinneringen, markeerWhatsapp
} from "../actions/adminActions";
import { STANDAARD_WHATSAPP_TEKST, telefoonVan, waNummer, whatsappSjabloon, berichtTekst, waUrl } from "../utils/whatsappBericht";
import NachtregistratieAdminPanel from "../components/NachtregistratieAdminPanel";
import SchoonmaakSectie, { type SchoonmaakData } from "../components/schoonmaak/SchoonmaakSectie";
import BeurtPaneel, { beurtPaneelOpen } from "../components/schoonmaak/BeurtPaneel";
import { haalSchoonmaakData } from "../actions/schoonmaakActions";
import { voyandoOphalen, neemDatumsOverVanVoyando } from "../actions/voyandoActions";
import { kanaalNaam, wijktAf, eerdereVerblijven } from "../utils/voyandoKern";
import type { VoyandoStand } from "../utils/voyando";
import { STATUS_LABEL } from "../utils/schoonmaakTypes";
import { formatDatumNL } from "../utils/toeristenbelasting";
import { fetchAvailableHeaderImages, fetchAvailableIcons, fetchAvailableThumbnails } from "../actions/assetActions";
import { listMediaImages, getImageUsageMap, getImagePreviewMap, isGithubConfigured, uploadMediaImage, deleteMediaImage, MediaImage, ImageUsage } from "../actions/mediaActions";
import { normalizeImageToWebp } from "../utils/imageNormalize";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import RichTextEditor from "../components/RichTextEditor";
import { FASES_VOOR_TEGELS, TEST_FASES, fasesVanTegel, vraagtOmNachtregistratie, toontOpMobiel, toontOpDesktop, accentVanTegel, isUitgelicht } from "../utils/testModus";
import ConfirmDialog from "../components/ConfirmDialog";
import DatumBereik from "../components/DatumBereik";
import ImageLightbox from "../components/ImageLightbox";
import { TALEN, VERTAALTALEN, vlagVan, naamVan } from "../utils/talen";
import { INTERACTIEVE_ONDERDELEN } from "../components/interactief/register";
import LandingspaginaHeader from "../components/LandingspaginaHeader";
import LandingspaginaPromo from "../components/LandingspaginaPromo";

const VISIBILITY_ACCENT: Record<string, { bg: string; border: string; label: string }> = {
    uitgelicht: { bg: "#f3f8ec", border: "#4A5D23", label: "✨ Uitgelicht" },
    nachtregistratie: { bg: "#fdecea", border: "#b3362a", label: "📋 Nachtregistratieformulier" },
};

const rijKnop: React.CSSProperties = { backgroundColor: "#e0e0e0", color: "#333", border: "none", borderRadius: "4px", padding: "5px 10px", cursor: "pointer", fontSize: "0.8rem", whiteSpace: "nowrap" };
const labelKnop: React.CSSProperties = { fontSize: "0.72rem", padding: "3px 10px", borderRadius: "12px", fontWeight: "bold", cursor: "pointer", whiteSpace: "nowrap" };

// "23-10 → 26-10-2026 · 3 nachten"; het jaar staat er twee keer als de boeking over de jaarwisseling loopt.
function periodeKort(checkIn: string, checkOut: string): string {
    if (!checkIn || !checkOut) return "";
    const n = Math.round((Date.parse(checkOut + "T12:00:00Z") - Date.parse(checkIn + "T12:00:00Z")) / 86400000);
    const van = checkIn.slice(0, 4) === checkOut.slice(0, 4) ? formatDatumNL(checkIn).slice(0, 5) : formatDatumNL(checkIn);
    return `${van} → ${formatDatumNL(checkOut)} · ${n} ${n === 1 ? "nacht" : "nachten"}`;
}

function samenvattingZichtbaarheid(item: any): string {
    const delen: string[] = [];
    const fases = fasesVanTegel(item);
    delen.push(fases.length >= FASES_VOOR_TEGELS.length
        ? "altijd"
        : fases.map(f => TEST_FASES.find(t => t.waarde === f)?.label.toLowerCase() || f).join(", "));
    if (!toontOpMobiel(item)) delen.push("niet op mobiel");
    if (!toontOpDesktop(item)) delen.push("niet op desktop");
    if (isUitgelicht(item)) delen.push("uitgelicht");
    if (vraagtOmNachtregistratie(item)) delen.push("nachtregistratie");
    return delen.join(" · ");
}

function SortableItem({ id, children, accent, titel, oog }: { id: string, children: React.ReactNode, accent?: string, titel?: string, oog?: { tekst: string, inhoud: React.ReactNode } }) {
    // Met een titel is de tegel een smalle balk die openklapt; zonder titel staat alles altijd open.
    const smal = titel !== undefined;
    const [open, setOpen] = useState(!smal);
    const [oogOpen, setOogOpen] = useState(false);
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };
    const accentStyle = accent && VISIBILITY_ACCENT[accent];
    const metLabel = !!accentStyle && !smal;
    return (
        <div ref={setNodeRef} style={style}>
            <div style={{
                padding: smal ? "9px 15px" : "15px",
                backgroundColor: accentStyle ? accentStyle.bg : "#f4f4f4",
                borderRadius: "8px",
                position: "relative" as const,
                borderLeft: accentStyle ? `4px solid ${accentStyle.border}` : "4px solid transparent",
                boxShadow: accentStyle ? `0 2px 8px ${accentStyle.border}22` : undefined,
            }}>
                {accentStyle && metLabel && (
                    <span style={{ position: "absolute", top: "10px", left: "22px", fontSize: "0.68rem", fontWeight: "bold", color: accentStyle.border, letterSpacing: "0.3px", pointerEvents: "none" }}>
                        {accentStyle.label}
                    </span>
                )}
                <div {...attributes} {...listeners} style={{ position: "absolute" as const, top: metLabel ? "28px" : smal ? "9px" : "12px", left: "10px", cursor: "grab", fontSize: "1.2rem", color: "#999", touchAction: "none", userSelect: "none" as const }}>
                    ☰
                </div>
                <div style={{ marginLeft: "30px", marginTop: metLabel ? "18px" : "0" }}>
                    {smal && (
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginRight: open ? "105px" : 0, minHeight: "28px" }}>
                            <button onClick={() => setOpen(o => !o)} title={open ? "Inklappen" : "Openen om te bewerken"} style={{ flex: "1 1 auto", minWidth: 0, textAlign: "left", background: "none", border: "none", padding: "2px 0", cursor: "pointer", fontSize: "0.95rem", fontWeight: "bold", color: "#333", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                <span style={{ display: "inline-block", width: "16px", color: "#4A5D23", fontSize: "0.8rem", transform: open ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}>▶</span>
                                {titel || "(zonder titel)"}
                            </button>
                            {oog && (
                                <button onClick={() => setOogOpen(o => !o)} aria-label="Zichtbaarheid" aria-expanded={oogOpen} title="Zichtbaarheid: klik om te wijzigen" style={{ flex: "0 1 auto", minWidth: 0, maxWidth: "62%", background: oogOpen ? "rgba(74,93,35,0.1)" : "none", border: "none", borderRadius: "6px", padding: "3px 8px", cursor: "pointer", fontSize: "0.8rem", color: "#777", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    👁 {oog.tekst}
                                </button>
                            )}
                        </div>
                    )}
                    {oog && oogOpen && (
                        <div style={{ marginTop: "8px", marginBottom: "6px", backgroundColor: "#f8f7f2", borderRadius: "8px", padding: "10px 12px" }}>{oog.inhoud}</div>
                    )}
                    {open && (smal ? <div style={{ marginTop: "10px" }}>{children}</div> : children)}
                </div>
            </div>
        </div>
    );
}

export default function AdminPage() {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [pin, setPin] = useState("");
    const [error, setError] = useState("");
    const [sessieGecontroleerd, setSessieGecontroleerd] = useState(false);

    // Dropdown assets
    const [availableImages, setAvailableImages] = useState<string[]>([]);
    const [imagePreviewUrls, setImagePreviewUrls] = useState<Record<string, string>>({});
    const [availableIcons, setAvailableIcons] = useState<string[]>([]);
    const [availableThumbnails, setAvailableThumbnails] = useState<string[]>([]);

    // Mediabibliotheek
    const [mediaImages, setMediaImages] = useState<MediaImage[]>([]);
    const [mediaUsage, setMediaUsage] = useState<Record<string, ImageUsage>>({});
    const [mediaLoaded, setMediaLoaded] = useState(false);
    const [isLoadingMedia, setIsLoadingMedia] = useState(false);
    const [mediaGithubOk, setMediaGithubOk] = useState<boolean | null>(null);
    const [isUploadingMedia, setIsUploadingMedia] = useState(false);
    const [uploadStatusLines, setUploadStatusLines] = useState<string[]>([]);
    const [pendingConflict, setPendingConflict] = useState<{ fileName: string; resolve: (mode: "overwrite" | "rename" | "cancel") => void } | null>(null);
    const [deletingImage, setDeletingImage] = useState<string | null>(null);
    const [blockedDelete, setBlockedDelete] = useState<{ name: string; locations: string[] } | null>(null);
    const [lightbox, setLightbox] = useState<{ src: string; name: string } | null>(null);
    const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

    // Generieke dialoog (vervangt de systeem-confirm/alert door iets in de huisstijl)
    const [dialog, setDialog] = useState<{
        title: string; message?: string; details?: string[];
        confirmLabel?: string; variant?: "danger" | "primary";
        onConfirm?: () => void;
    } | null>(null);
    const showAlert = (title: string, message?: string, variant: "danger" | "primary" = "primary") =>
        setDialog({ title, message, variant });

    // Form states
    const [propName, setPropName] = useState("");
    const [hostName, setHostName] = useState("");
    const [phone, setPhone] = useState("");
    const [headerImage, setHeaderImage] = useState("");
    const [subtitle, setSubtitle] = useState("");
    const [keyCode, setKeyCode] = useState("");

    // Dynamic Arrays
    const [insights, setInsights] = useState<{ icon: string, title: string, subtitle: string, action: string, detailContent?: string, image?: string, widgetCode?: string, hideOnMobile?: boolean, visibility?: string, fases?: string[], uitgelicht?: boolean, alleenLegeNachtregistratie?: boolean, toonMobiel?: boolean, toonDesktop?: boolean, stappen?: { image?: string, tekst?: string, volleBreedte?: boolean }[], interactief?: string }[]>([]);
    const [videos, setVideos] = useState<{ title: string, thumb: string, url: string, subtitle?: string, leafStyle?: string, leafRotate?: number, leafScale?: number, leafTranslateX?: number, leafTranslateY?: number }[]>([]);
    const [omgeving, setOmgeving] = useState<{ name: string, desc: string, image: string, url: string, adres: string, widgetCode?: string, distance?: string, walkTime?: string, bikeTime?: string, carTime?: string }[]>([]);
    const [chatbotContext, setChatbotContext] = useState("");
    const [expiredPageContent, setExpiredPageContent] = useState("");
    const [aiPrompt, setAiPrompt] = useState(`Je bent een assistent die websites samenvat voor een vakantie-app. Maak een aantrekkelijke, beknopte samenvatting in HTML-opmaak geschikt voor vakantiegasten.

Gebruik deze HTML-elementen:
- <h3> voor kopjes
- <p> voor alinea's
- <ul><li> voor opsommingen
- <strong> voor belangrijke woorden
- <em> voor sfeervolle beschrijvingen

Houd het kort (max 200 woorden), uitnodigend en informatief. Schrijf in het Nederlands.`);
    const [summarizingIndex, setSummarizingIndex] = useState<number | null>(null);
    const [aiMaxChars, setAiMaxChars] = useState(4000);

    // Bookings states
    const [bookings, setBookings] = useState<{ id: string, guestName: string, checkIn: string, checkOut: string, language?: string, nachtregistratie?: any }[]>([]);
    const [newGuestName, setNewGuestName] = useState("");
    const [newCheckIn, setNewCheckIn] = useState("");
    const [newCheckOut, setNewCheckOut] = useState("");
    const [newLanguage, setNewLanguage] = useState("nl");
    const [newBookingNumber, setNewBookingNumber] = useState("");
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValues, setEditValues] = useState<{ checkIn: string, checkOut: string, language: string, bookingNumber: string }>({ checkIn: "", checkOut: "", language: "nl", bookingNumber: "" });
    const [expandedRegId, setExpandedRegId] = useState<string | null>(null);
    const [schoonmaak, setSchoonmaak] = useState<SchoonmaakData | null>(null);
    const [expandedSchoonmaakId, setExpandedSchoonmaakId] = useState<string | null>(null);
    const [bookingFilter, setBookingFilter] = useState<"nieuw" | "verlopen" | "alle">("nieuw");
    const [bookingSearch, setBookingSearch] = useState("");
    const [gastFilter, setGastFilter] = useState<string | null>(null);
    const [kanaalFilter, setKanaalFilter] = useState<string | null>(null);
    const [annuleringFilter, setAnnuleringFilter] = useState(false);
    const isGeannuleerdeBoeking = (b: any) => !!b.geannuleerd || (!!b.voyando && b.voyando.status !== "accepted");
    const pastBijLabelFilter = (b: any) => (!kanaalFilter || (!!b.voyando && kanaalNaam(b.voyando.kanaal) === kanaalFilter)) && (!annuleringFilter || isGeannuleerdeBoeking(b));
    const [staanplaats, setStaanplaats] = useState("");
    const [campingEmail, setCampingEmail] = useState("");
    const [whatsappTekst, setWhatsappTekst] = useState("");
    const [whatsappVertaald, setWhatsappVertaald] = useState<Record<string, string>>({});
    const [whatsappGestuurd, setWhatsappGestuurd] = useState<Record<string, string>>({});

    const [voyando, setVoyando] = useState<{ actief: boolean; stand: VoyandoStand } | null>(null);
    const [voyandoBezig, setVoyandoBezig] = useState(false);
    const [voyandoPopup, setVoyandoPopup] = useState(false);
    // Wat er in de inrichting is ingevuld, per opslagactie. "Alles Opslaan" staat er alleen als dit afwijkt van wat is opgeslagen.
    const huidig: Record<string, string> = useMemo(() => ({
        algemeen: JSON.stringify([propName, hostName, phone, subtitle, headerImage, keyCode, staanplaats, campingEmail, whatsappTekst]),
        insights: JSON.stringify(insights),
        videos: JSON.stringify(videos),
        omgeving: JSON.stringify([omgeving, aiPrompt, aiMaxChars]),
        chatbot: JSON.stringify(chatbotContext),
        verlopen: JSON.stringify(expiredPageContent),
    }), [propName, hostName, phone, subtitle, headerImage, keyCode, staanplaats, campingEmail, whatsappTekst, insights, videos, omgeving, aiPrompt, aiMaxChars, chatbotContext, expiredPageContent]);
    const [opgeslagen, setOpgeslagen] = useState<Record<string, string> | null>(null);
    const [geladen, setGeladen] = useState(0);
    const huidigRef = useRef(huidig);
    huidigRef.current = huidig;
    useEffect(() => { if (geladen) setOpgeslagen(huidigRef.current); }, [geladen]);
    const markeerOpgeslagen = (...delen: string[]) => setOpgeslagen(o => o ? { ...o, ...Object.fromEntries(delen.map(d => [d, huidigRef.current[d]])) } : o);
    const nietOpgeslagen = !!opgeslagen && Object.keys(huidig).some(k => huidig[k] !== opgeslagen[k]);
    const eerder = useMemo(() => eerdereVerblijven(bookings, phone), [bookings, phone]);
    const verblijvenVanGast = useMemo(() => {
        if (!gastFilter) return null;
        const ids = new Set([gastFilter, ...(eerder.get(gastFilter) || []).map((e: any) => e.id)]);
        for (const [id, lijst] of eerder) if (lijst.some((e: any) => e.id === gastFilter)) ids.add(id);
        return ids;
    }, [gastFilter, eerder]);
    // De timer hieronder leeft langer dan één render en ziet anders een oude waarde.
    const magBoekingenVerversen = useRef(true);
    magBoekingenVerversen.current = !editingId && !expandedRegId;

    const [isSaving, setIsSaving] = useState(false);
    const [isTranslating, setIsTranslating] = useState<string | null>(null);
    const [toonVertaalMenu, setToonVertaalMenu] = useState(false);
    const [saveMessage, setSaveMessage] = useState("");

    useEffect(() => {
        localStorage.removeItem("veluwe_admin_auth");
        checkBeheerSessie().then(ok => {
            setSessieGecontroleerd(true);
            if (ok) {
                setIsAuthenticated(true);
                laadAlles();
            }
        });
    }, []);

    const herlaadSchoonmaak = async () => {
        try {
            setSchoonmaak(await haalSchoonmaakData());
        } catch (e) {
            console.error("Schoonmaak laden mislukt:", e);
        }
    };

    const haalVoyando = async (forceer = false) => {
        try {
            if (forceer) setVoyandoBezig(true);
            const res = await voyandoOphalen(forceer);
            setVoyando(res);
            if (res.actief) {
                const data = await fetchAdminData();
                setBookings(data.bookings || []);
            }
        } catch (e) {
            console.error("Voyando ophalen mislukt:", e);
        } finally {
            setVoyandoBezig(false);
        }
        await herlaadSchoonmaak();
    };

    useEffect(() => {
        if (!isAuthenticated) return;
        const vernieuw = () => {
            if (document.visibilityState !== "visible" || beurtPaneelOpen()) return;
            if (magBoekingenVerversen.current) haalVoyando();
            else herlaadSchoonmaak();
        };
        const timer = setInterval(vernieuw, 60_000);
        document.addEventListener("visibilitychange", vernieuw);
        window.addEventListener("focus", vernieuw);
        return () => {
            clearInterval(timer);
            document.removeEventListener("visibilitychange", vernieuw);
            window.removeEventListener("focus", vernieuw);
        };
    }, [isAuthenticated]);

    // Link vanuit Eiland: ?boeking=<nummer> klapt die boeking open en scrolt ernaartoe. Alleen weergave; inloggen blijft nodig.
    const [gemarkeerdId, setGemarkeerdId] = useState<string | null>(null);
    useEffect(() => {
        if (!isAuthenticated || !bookings.length) return;
        const gevraagd = new URLSearchParams(window.location.search).get("boeking");
        if (!gevraagd) return;
        window.history.replaceState(null, "", window.location.pathname);
        const b = bookings.find(x => x.id === gevraagd || String((x as any).voyando?.id ?? "") === gevraagd);
        if (!b) return;
        setGastFilter(null);
        setKanaalFilter(null);
        setAnnuleringFilter(false);
        setBookingSearch("");
        setBookingFilter(new Date(b.checkOut + "T12:00:00") < new Date() ? "verlopen" : "nieuw");
        setExpandedRegId(b.id);
        setExpandedSchoonmaakId(b.id);
        setGemarkeerdId(b.id);
        // Tweede keer: de secties eronder laden nog na en duwen de lijst dan weg.
        const naar = () => document.getElementById(`boeking-${b.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(naar, 300);
        setTimeout(naar, 1500);
        setTimeout(() => setGemarkeerdId(null), 6000);
    }, [isAuthenticated, bookings]);

    const toonMelding = (melding: string) => {
        setSaveMessage(melding);
        if (!melding.startsWith("⏳")) setTimeout(() => setSaveMessage(""), melding.startsWith("❌") || melding.startsWith("⚠️") ? 6000 : 3500);
    };

    const laadAlles = () => {
        herlaadSchoonmaak();
        fetchAvailableHeaderImages().then(setAvailableImages);
        fetchAvailableIcons().then(setAvailableIcons);
        fetchAvailableThumbnails().then(setAvailableThumbnails);
        getImagePreviewMap().then(setImagePreviewUrls);

        fetchAdminData().then(data => {
            setPropName(data.property.name);
            setHostName(data.property.host.name);
            setPhone(data.property.host.phone);
            setHeaderImage(data.property.headerImage || "");
            setSubtitle(data.property.subtitle || "Welkom terug");
            setKeyCode((data.property as any).keyCode || "");

            setInsights((data.insights || []).map((item: any) => ({ ...item, detailContent: item.detailContent || "", widgetCode: item.widgetCode || "" })));

            setVideos(data.videos || []);
            setOmgeving(((data as any).omgeving || (data as any).restaurants || []).map((tip: any) => ({ ...tip, widgetCode: tip.widgetCode || "" })));
            setBookings(data.bookings || []);
            setStaanplaats((data.property as any).staanplaats || "");
            setCampingEmail((data.property as any).campingEmail || "");
            setWhatsappTekst((data.property as any).whatsappTekst || "");
            setWhatsappVertaald(Object.fromEntries(Object.entries((data as any).translations || {}).map(([taal, t]: [string, any]) => [taal, t?.property?.whatsappTekst || ""])));
            setChatbotContext(data.chatbotContext || "");
            setExpiredPageContent((data as any).expiredPageContent || "");
            if ((data as any).aiPrompt) setAiPrompt((data as any).aiPrompt);
            if ((data as any).aiMaxChars) setAiMaxChars((data as any).aiMaxChars);
            setGeladen(n => n + 1);
            haalVoyando();
        });
        leesWhatsappHerinneringen().then(setWhatsappGestuurd).catch(() => {});
    };

    const handleLogin = async () => {
        const res = await verifyAdminPin(pin);
        if (res.ok) {
            setIsAuthenticated(true);
            setError("");
            laadAlles();
        } else {
            setError(res.error || "Ongeldige PIN.");
        }
    };

    const handleLogout = async () => {
        await logoutBeheer();
        setIsAuthenticated(false);
        setPin("");
    };

    // Na een nieuwe deploy kent een oud tabblad de serveracties niet meer: de aanroep gooit dan een fout in plaats van een antwoord te geven.
    const veilig = async (actie: () => Promise<any>) => {
        try {
            return await actie();
        } catch (e) {
            console.error(e);
            return { success: false, error: "Geen verbinding met de server. Herlaad de pagina (Cmd+Shift+R) en probeer het opnieuw." };
        }
    };

    const runSaveAction = async (actionFn: () => Promise<any>, successMsg: string, deel?: string) => {
        setIsSaving(true);
        setSaveMessage("⏳ Aan het opslaan...");
        const res = await veilig(actionFn);
        setIsSaving(false);
        if (res.success) {
            if (deel) markeerOpgeslagen(deel);
            setSaveMessage("✅ " + successMsg);
            setTimeout(() => setSaveMessage(""), 3500);
        } else {
            setSaveMessage("❌ " + res.error);
            setTimeout(() => setSaveMessage(""), 5000);
        }
    };

    const vertaalEenTaal = async (code: string) => {
        const payload = {
            property: { name: propName, subtitle, host: { name: hostName, phone }, whatsappTekst: whatsappTekst.trim() || STANDAARD_WHATSAPP_TEKST },
            insights, videos, omgeving, expiredPageContent,
            talen: [code],
        };
        const res = await fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        // Bij een time-out stuurt Vercel een HTML-foutpagina terug; res.json() geeft dan
        // een onbegrijpelijke "invalid JSON"-melding.
        const tekst = await res.text();
        let data: any;
        try {
            data = JSON.parse(tekst);
        } catch {
            throw new Error(res.status === 504 || !res.ok
                ? `de vertaaldienst reageerde niet op tijd (${res.status})`
                : "onleesbaar antwoord van de vertaaldienst");
        }

        if (data.error) throw new Error(data.error);
        if (!data[code]) throw new Error("geen vertaling ontvangen");

        const saveRes = await updateTranslationsVoorTaal(code, data[code]);
        if (!saveRes.success) throw new Error(saveRes.error || "opslaan mislukt");
        const vertaaldeTekst = data[code]?.property?.whatsappTekst;
        if (typeof vertaaldeTekst === "string") setWhatsappVertaald(v => ({ ...v, [code]: vertaaldeTekst }));
    };

    const handleTranslate = async (code: string) => {
        setIsTranslating(code);
        setSaveMessage(`⏳ Bezig met vertalen naar ${naamVan(code)}... (dit duurt ongeveer een minuut)`);
        try {
            await vertaalEenTaal(code);
            setSaveMessage(`✅ ${vlagVan(code)} ${naamVan(code)} vertaald en opgeslagen`);
            setTimeout(() => setSaveMessage(""), 4000);
        } catch (e: any) {
            setSaveMessage(`❌ ${naamVan(code)} mislukt: ${e.message}`);
            setTimeout(() => setSaveMessage(""), 8000);
        }
        setIsTranslating(null);
    };

    const handleTranslateAll = async () => {
        const gelukt: string[] = [];
        const mislukt: string[] = [];
        for (const taal of VERTAALTALEN) {
            setIsTranslating(taal.code);
            setSaveMessage(`⏳ ${taal.vlag} ${taal.naam} (${gelukt.length + mislukt.length + 1} van ${VERTAALTALEN.length})...`);
            try {
                await vertaalEenTaal(taal.code);
                gelukt.push(taal.vlag);
            } catch {
                mislukt.push(taal.naam);
            }
        }
        setIsTranslating(null);
        setSaveMessage(mislukt.length
            ? `⚠️ Vertaald: ${gelukt.join(" ") || "niets"} — mislukt: ${mislukt.join(", ")}`
            : `✅ Vertaald naar ${gelukt.join(" ")}`);
        setTimeout(() => setSaveMessage(""), 8000);
    };

    const handleSaveGeneral = () => runSaveAction(
        () => updateGeneralInfo(propName, hostName, phone, subtitle, headerImage, keyCode, staanplaats, campingEmail, whatsappTekst),
        "Algemene info succesvol opgeslagen!", "algemeen"
    );

    const handleSaveInsights = () => runSaveAction(() => updateInsights(insights), "Home Items succesvol opgeslagen!", "insights");
    const handleSaveVideos = () => runSaveAction(() => updateVideos(videos), "Videoinstructies succesvol opgeslagen!", "videos");
    const handleSaveOmgeving = () => runSaveAction(
        () => updateOmgevingWithAi(omgeving, aiPrompt, aiMaxChars),
        "Omgeving succesvol opgeslagen!", "omgeving"
    );
    const handleSaveChatbotContext = () => runSaveAction(() => updateChatbotContext(chatbotContext), "Chatbot context succesvol opgeslagen!", "chatbot");
    const handleSaveExpiredPage = () => runSaveAction(() => updateExpiredPageContent(expiredPageContent), "Verlopen pagina succesvol opgeslagen!", "verlopen");

    const loadMediaLibrary = async (force = false) => {
        if ((mediaLoaded && !force) || isLoadingMedia) return;
        setIsLoadingMedia(true);
        // Eerst de lijst, daarna de gebruik-check op precies díe lijst: anders kunnen beide
        // een eigen (net andere) momentopname van GitHub krijgen en mist een tegel zijn usage.
        const [images, ghOk] = await Promise.all([listMediaImages(), isGithubConfigured()]);
        const usage = await getImageUsageMap(images.map(i => i.name));
        setMediaImages(images);
        setMediaUsage(usage);
        setMediaGithubOk(ghOk);
        setMediaLoaded(true);
        setIsLoadingMedia(false);
    };

    const handleMediaUpload = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        setIsUploadingMedia(true);
        const lines: string[] = [];
        setUploadStatusLines([...lines]);

        for (const file of Array.from(fileList)) {
            lines.push(`⏳ ${file.name} normaliseren...`);
            setUploadStatusLines([...lines]);
            try {
                const { base64 } = await normalizeImageToWebp(file);
                let result = await uploadMediaImage(file.name, base64, "new");

                if (!result.ok && result.reason === "exists") {
                    const choice = await new Promise<"overwrite" | "rename" | "cancel">(resolve => {
                        setPendingConflict({ fileName: file.name, resolve });
                    });
                    setPendingConflict(null);
                    if (choice === "cancel") {
                        lines.push(`⏭️ ${file.name}: overgeslagen (naam bestaat al)`);
                        setUploadStatusLines([...lines]);
                        continue;
                    }
                    result = await uploadMediaImage(file.name, base64, choice);
                }

                if (result.ok) {
                    lines.push(`✅ ${file.name} → ${result.fileName} (commit onderweg, ±1-2 min tot live)`);
                } else {
                    const msg = result.reason === "no-token" ? "GITHUB_TOKEN ontbreekt" : (result.message || result.reason);
                    lines.push(`❌ ${file.name}: ${msg}`);
                }
            } catch (e: any) {
                lines.push(`❌ ${file.name}: ${e.message || "onbekende fout"}`);
            }
            setUploadStatusLines([...lines]);
        }

        setIsUploadingMedia(false);
        await loadMediaLibrary(true);
        fetchAvailableHeaderImages().then(setAvailableImages);
        getImagePreviewMap().then(setImagePreviewUrls);
    };

    const handleDeleteMedia = (name: string) => {
        const usage = mediaUsage[name];
        if (usage && usage.used) {
            setBlockedDelete({ name, locations: usage.locations });
            return;
        }
        setConfirmDelete(name);
    };

    const doDeleteMedia = async (name: string) => {
        setConfirmDelete(null);
        setDeletingImage(name);
        const result = await deleteMediaImage(name);

        if (result.ok) {
            await loadMediaLibrary(true);
            fetchAvailableHeaderImages().then(setAvailableImages);
            getImagePreviewMap().then(setImagePreviewUrls);
        } else if (result.reason === "in-use") {
            setBlockedDelete({ name, locations: result.locations || [] });
        } else {
            showAlert(
                "Verwijderen mislukt",
                result.reason === "no-token" ? "GITHUB_TOKEN ontbreekt." : (result.message || result.reason),
                "danger"
            );
        }
        setDeletingImage(null);
    };

    const handleSaveAll = async () => {
        setIsSaving(true);
        setSaveMessage("⏳ Alles aan het opslaan...");
        // Na elkaar: elke actie leest en schrijft dezelfde sleutel, tegelijk zouden ze elkaars wijziging overschrijven.
        const results = [
            await veilig(() => updateGeneralInfo(propName, hostName, phone, subtitle, headerImage, keyCode, staanplaats, campingEmail, whatsappTekst)),
            await veilig(() => updateInsights(insights)),
            await veilig(() => updateVideos(videos)),
            await veilig(() => updateOmgevingWithAi(omgeving, aiPrompt, aiMaxChars)),
            await veilig(() => updateChatbotContext(chatbotContext)),
            await veilig(() => updateExpiredPageContent(expiredPageContent)),
        ];
        setIsSaving(false);
        if (results.every(r => r.success)) {
            markeerOpgeslagen(...Object.keys(huidigRef.current));
            setSaveMessage("✅ Alle wijzigingen zijn succesvol opgeslagen!");
            setTimeout(() => setSaveMessage(""), 4000);
        } else {
            setSaveMessage("❌ Er is iets misgegaan bij het opslaan van één of meerdere velden.");
            setTimeout(() => setSaveMessage(""), 5000);
        }
    };

    const handleAiSummary = async (idx: number) => {
        const tip = omgeving[idx];
        if (!tip.url) return;
        setSummarizingIndex(idx);
        try {
            const res = await fetch('/api/summarize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: tip.url, prompt: aiPrompt, maxChars: aiMaxChars }),
            });
            const data = await res.json();
            if (data.error) {
                showAlert("Samenvatten mislukt", data.error, "danger");
            } else {
                const n = [...omgeving];
                n[idx].desc = data.summary;
                setOmgeving(n);
            }
        } catch (e) {
            showAlert("Samenvatten mislukt", "Er ging iets mis bij het ophalen van de pagina.", "danger");
        }
        setSummarizingIndex(null);
    };

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    function makeDragEnd<T>(items: T[], setItems: (items: T[]) => void) {
        return (event: DragEndEvent) => {
            const { active, over } = event;
            if (over && active.id !== over.id) {
                const oldIndex = items.findIndex((_, i) => `item-${i}` === active.id);
                const newIndex = items.findIndex((_, i) => `item-${i}` === over.id);
                setItems(arrayMove(items, oldIndex, newIndex));
            }
        };
    }

    const refreshBookings = async () => {
        const data = await fetchAdminData();
        setBookings(data.bookings || []);
        await herlaadSchoonmaak();
    };

    const handleAddBooking = async () => {
        if (!newGuestName || !newCheckIn || !newCheckOut) {
            setSaveMessage("❌ Vul alle verplichte boeking velden in.");
            return;
        }
        setIsSaving(true);
        setSaveMessage("⏳ Bezig met toevoegen...");
        const res = await veilig(() => addBooking(newGuestName, newCheckIn, newCheckOut, newLanguage, newBookingNumber));
        setIsSaving(false);
        if (res.success) {
            setSaveMessage("✅ Boeking toegevoegd!");
            setNewGuestName(""); setNewCheckIn(""); setNewCheckOut(""); setNewBookingNumber("");
            await refreshBookings();
            setTimeout(() => setSaveMessage(""), 3000);
        } else {
            setSaveMessage("❌ " + res.error);
            setTimeout(() => setSaveMessage(""), 5000);
        }
    };

    const handleSaveBooking = async () => {
        if (!editingId) return;
        setIsSaving(true);
        setSaveMessage("⏳ Opslaan...");
        const res = await veilig(() => updateBooking(editingId, editValues.checkIn, editValues.checkOut, editValues.language, editValues.bookingNumber));
        setIsSaving(false);
        if (res.success) {
            setSaveMessage("✅ Opgeslagen!");
            setEditingId(null);
            await refreshBookings();
            setTimeout(() => setSaveMessage(""), 3000);
        } else {
            setSaveMessage("❌ " + res.error);
            setTimeout(() => setSaveMessage(""), 5000);
        }
    };

    const handleRemoveBooking = (id: string) => {
        const boeking = bookings.find(b => b.id === id);
        setDialog({
            title: "Boeking verwijderen?",
            message: boeking
                ? `"${boeking.guestName}" wordt definitief verwijderd. De gastenlink werkt daarna niet meer.`
                : "Deze boeking wordt definitief verwijderd. De gastenlink werkt daarna niet meer.",
            confirmLabel: "Ja, verwijderen",
            variant: "danger",
            onConfirm: () => { setDialog(null); doRemoveBooking(id); },
        });
    };

    const handleTaal = async (booking: any, taal: string) => {
        setIsSaving(true);
        const res = await veilig(() => updateBooking(booking.id, booking.checkIn, booking.checkOut, taal));
        setIsSaving(false);
        if (res.success) {
            await refreshBookings();
            toonMelding(`✅ Taal van ${booking.guestName}: ${naamVan(taal)}`);
        } else {
            toonMelding("❌ " + res.error);
        }
    };

    const handleNeemOver = (booking: any) => {
        const v = booking.voyando;
        setDialog({
            title: "Datums overnemen van Voyando?",
            message: `"${booking.guestName}" staat in beheer op ${formatDatumNL(booking.checkIn)} t/m ${formatDatumNL(booking.checkOut)}. In Voyando is het ${formatDatumNL(v.checkIn)} t/m ${formatDatumNL(v.checkOut)}. De schoonmaakbeurt schuift mee.`,
            confirmLabel: "Ja, overnemen",
            variant: "primary",
            onConfirm: async () => {
                setDialog(null);
                const res = await veilig(() => neemDatumsOverVanVoyando(booking.id));
                if (res.success) {
                    await refreshBookings();
                    toonMelding("✅ Datums overgenomen uit Voyando.");
                } else {
                    toonMelding("❌ " + res.error);
                }
            },
        });
    };

    const doRemoveBooking = async (id: string) => {
        setIsSaving(true);
        setSaveMessage("⏳ Aan het verwijderen...");
        const res = await veilig(() => removeBooking(id));
        setIsSaving(false);
        if (res.success) {
            await refreshBookings();
            setTimeout(() => setSaveMessage(""), 2000);
        } else {
            setSaveMessage("❌ " + res.error);
            setTimeout(() => setSaveMessage(""), 5000);
        }
    };

    const [copiedId, setCopiedId] = useState<string | null>(null);

    const copyToClipboard = (text: string, id: string) => {
        navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    if (!sessieGecontroleerd) {
        return <div style={{ height: "100vh", backgroundColor: "#f4f4f4" }} />;
    }

    if (!isAuthenticated) {
        return (
            <div style={{ display: "flex", height: "100vh", alignItems: "center", justifyContent: "center", backgroundColor: "#f4f4f4" }}>
                <div style={{ backgroundColor: "white", padding: "40px", borderRadius: "12px", boxShadow: "0 10px 30px rgba(0,0,0,0.1)", textAlign: "center", maxWidth: "400px" }}>
                    <h1 style={{ color: "#333", marginBottom: "10px", fontSize: "1.5rem" }}>Beheerderspaneel</h1>
                    <p style={{ color: "#666", marginBottom: "20px" }}>Voer uw geheime beheerder-PIN in.</p>
                    <input
                        type="password"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                        style={{ padding: "12px", width: "100%", fontSize: "1.2rem", textAlign: "center", borderRadius: "8px", border: "1px solid #ccc", marginBottom: "15px" }}
                        placeholder="PIN Code"
                    />
                    {error && <p style={{ color: "red", fontSize: "0.9rem", marginBottom: "15px" }}>{error}</p>}
                    <button onClick={handleLogin} style={{ backgroundColor: "#4A5D23", color: "white", padding: "12px 24px", border: "none", borderRadius: "8px", cursor: "pointer", width: "100%", fontSize: "1.1rem" }}>Inloggen</button>
                    <p style={{ marginTop: "20px", fontSize: "0.8rem", color: "#999" }}>Let op: Voor geautoriseerde hosts only.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="beheer-buiten" style={{ backgroundColor: "#f9f9f9", minHeight: "100vh" }}>
            <div className="beheer-kaart" style={{ maxWidth: "800px", margin: "0 auto", backgroundColor: "white", borderRadius: "16px", boxShadow: "0 8px 20px rgba(0,0,0,0.05)", overflow: "hidden" }}>
                <div style={{ backgroundColor: "#4A5D23", padding: "12px 24px", color: "white", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "15px" }}>
                    <div>
                        <h1 style={{ margin: 0, fontSize: "1.35rem", fontFamily: "'Lora', serif", color: "white" }}>Beheer Veluwe Droomchalet Webapp</h1>
                    </div>
                    <div style={{ display: "flex", gap: "10px" }}>
                        <div style={{ position: "relative" }}>
                            <button
                                onClick={() => setToonVertaalMenu(v => !v)}
                                disabled={!!isTranslating}
                                title="Vertaal de teksten van de gast-app" style={{ backgroundColor: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.4)", borderRadius: "6px", color: "white", padding: "8px 16px", cursor: isTranslating ? "wait" : "pointer", fontWeight: "bold", opacity: isTranslating ? 0.7 : 1 }}
                            >
                                {isTranslating ? `⏳ ${naamVan(isTranslating)}...` : "Vertaal ▾"}
                            </button>
                            {toonVertaalMenu && !isTranslating && (
                                <div style={{ position: "absolute", top: "calc(100% + 6px)", right: 0, zIndex: 30, backgroundColor: "white", borderRadius: "10px", boxShadow: "0 10px 24px rgba(0,0,0,0.18)", padding: "6px", minWidth: "190px" }}>
                                    {VERTAALTALEN.map(t => (
                                        <button
                                            key={t.code}
                                            onClick={() => { setToonVertaalMenu(false); handleTranslate(t.code); }}
                                            style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: "10px 12px", borderRadius: "6px", cursor: "pointer", color: "#333", fontSize: "0.95rem" }}
                                        >
                                            {t.vlag} {t.naam}
                                        </button>
                                    ))}
                                    <div style={{ borderTop: "1px solid #eee", margin: "4px 0" }} />
                                    <button
                                        onClick={() => { setToonVertaalMenu(false); handleTranslateAll(); }}
                                        style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: "10px 12px", borderRadius: "6px", cursor: "pointer", color: "#333", fontWeight: "bold", fontSize: "0.95rem" }}
                                    >
                                        🌍 Alle talen (duurt lang)
                                    </button>
                                </div>
                            )}
                        </div>
                        <button onClick={handleLogout} style={{ backgroundColor: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.4)", borderRadius: "6px", color: "white", padding: "8px 16px", cursor: "pointer", fontWeight: "bold", backdropFilter: "blur(4px)" }}>
                            Uitloggen
                        </button>
                    </div>
                </div>

                <div className="beheer-inhoud">
                    <style dangerouslySetInnerHTML={{
                        __html: `
                        @keyframes toastSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                        .sectie[open] > .sectie-kop { border-bottom: 2px solid #eef0ea; padding-bottom: 10px; }
                        .beheer-buiten { padding: 40px 20px; }
                        .beheer-inhoud { padding: 30px; }
                        .groepskop { font-size: 0.72rem; font-weight: bold; letter-spacing: 0.08em; text-transform: uppercase; color: #8a8f80; padding-left: 4px; margin-bottom: -6px; }
                        @media (max-width: 600px) {
                            .beheer-buiten { padding: 0; }
                            .beheer-kaart { border-radius: 0 !important; box-shadow: none !important; }
                            .beheer-inhoud { padding: 12px 10px; }
                            .sectie { padding: 10px 12px !important; }
                        }
                        @keyframes toastFade { from { opacity: 0; transform: translate(-50%, 20px); } to { opacity: 1; transform: translate(-50%, 0); } }
                    `}} />
                    {saveMessage && (
                        <div style={{
                            position: "fixed",
                            bottom: "40px",
                            left: "50%",
                            transform: "translateX(-50%)",
                            zIndex: 99999,
                            backgroundColor: saveMessage.includes("❌") ? "rgba(220, 38, 38, 0.9)" : "rgba(40, 40, 40, 0.85)",
                            backdropFilter: "blur(12px)",
                            WebkitBackdropFilter: "blur(12px)",
                            color: "white",
                            padding: "14px 28px",
                            borderRadius: "50px",
                            fontWeight: "bold",
                            boxShadow: "0 10px 40px rgba(0,0,0,0.2)",
                            display: "flex",
                            alignItems: "center",
                            gap: "12px",
                            animation: "toastFade 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards"
                        }}>
                            {saveMessage.includes("⏳") && (
                                <div style={{ width: "20px", height: "20px", border: "3px solid rgba(255,255,255,0.3)", borderTopColor: "white", borderRadius: "50%", animation: "toastSpin 1s linear infinite" }} />
                            )}
                            <span style={{ fontSize: "1rem", letterSpacing: "0.2px" }}>{saveMessage.replace("⏳ ", "")}</span>
                        </div>
                    )}

                    <div style={{ display: "grid", gap: "14px" }}>
                        <div className="groepskop">Dagelijks</div>
                        {/* Sectie: Boekingen */}
                        <details open className="sectie" style={{ border: "1px solid #4A5D23", borderRadius: "12px", padding: "14px 18px", backgroundColor: "#fcfefc" }}>
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#4A5D23", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>📅 Boekingen
                                {voyando?.actief && (
                                    <button
                                        aria-label="Historie"
                                        title={voyando.stand.gelukt === false ? "Ophalen uit Voyando is mislukt" : "Historie uit Voyando"}
                                        onClick={e => { e.preventDefault(); e.stopPropagation(); setVoyandoPopup(true); }}
                                        style={{ marginLeft: "10px", verticalAlign: "middle", width: "26px", height: "26px", borderRadius: "50%", border: `1px solid ${voyando.stand.gelukt === false ? "#d9534f" : "#cfdcb8"}`, backgroundColor: voyando.stand.gelukt === false ? "#fde8e6" : "white", cursor: "pointer", padding: 0, fontSize: "0.85rem", lineHeight: 1 }}
                                    >{voyando.stand.gelukt === false ? "⚠️" : "🕘"}</button>
                                )}
                                {bookings.some(b => (b as any).isTest) && (
                                    <a
                                        href={`/b/${bookings.find(b => (b as any).isTest)!.id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label="Testgast"
                                        title="Gast-app van de testgast openen"
                                        onClick={e => e.stopPropagation()}
                                        style={{ marginLeft: "8px", verticalAlign: "middle", display: "inline-flex", alignItems: "center", justifyContent: "center", width: "26px", height: "26px", borderRadius: "50%", border: "1px solid #cfdcb8", backgroundColor: "white", fontSize: "0.85rem", lineHeight: 1, textDecoration: "none", boxSizing: "border-box" }}
                                    >🧪</a>
                                )}
                            </summary>
                            <div style={{ marginTop: "15px" }}>
                                {voyando && !voyando.actief && <p style={{ fontSize: "0.9rem", color: "#666", marginBottom: "15px" }}>Genereer unieke links voor elke boeking zodat gasten direct begroet worden met hun eigen vertrekdata.</p>}

                                {/* Filter: nieuw / verlopen / alle */}
                                <div style={{ display: "flex", gap: "6px", marginBottom: "12px", flexWrap: "wrap", alignItems: "center" }}>
                                    {(["nieuw", "verlopen", "alle"] as const).map(f => {
                                        const echte = bookings.filter(b => !(b as any).isTest && pastBijLabelFilter(b));
                                        const count = f === "alle" ? echte.length : echte.filter(b => (new Date(b.checkOut + "T12:00:00") < new Date()) === (f === "verlopen")).length;
                                        return (
                                            <button key={f} onClick={() => setBookingFilter(f)} style={{ padding: "6px 14px", borderRadius: "20px", border: bookingFilter === f ? "1px solid #4A5D23" : "1px solid #ddd", backgroundColor: bookingFilter === f ? "#4A5D23" : "white", color: bookingFilter === f ? "white" : "#666", fontSize: "0.82rem", fontWeight: "bold", cursor: "pointer" }}>
                                                {f === "nieuw" ? "Nieuw" : f === "verlopen" ? "Verlopen" : "Alle"} ({count})
                                            </button>
                                        );
                                    })}
                                    <input type="text" value={bookingSearch} onChange={e => setBookingSearch(e.target.value)} placeholder="🔍 Zoek op naam of boekingsnr..." style={{ padding: "6px 12px", borderRadius: "20px", border: "1px solid #ddd", fontSize: "0.82rem", flex: "1 1 160px", minWidth: "140px" }} />
                                </div>
                                {gastFilter && (
                                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", padding: "8px 12px", borderRadius: "8px", backgroundColor: "#ede9fe", color: "#5b21b6", fontSize: "0.85rem" }}>
                                        <span style={{ flex: 1 }}>🔁 Alle verblijven van <strong>{bookings.find(b => b.id === gastFilter)?.guestName}</strong> ({verblijvenVanGast?.size})</span>
                                        <button onClick={() => setGastFilter(null)} style={{ border: "none", background: "white", color: "#5b21b6", borderRadius: "14px", padding: "3px 10px", cursor: "pointer", fontSize: "0.8rem", fontWeight: "bold" }}>✕ Filter wissen</button>
                                    </div>
                                )}
                                {!gastFilter && kanaalFilter && (
                                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", padding: "8px 12px", borderRadius: "8px", backgroundColor: "#eef2f7", color: "#4a5a70", fontSize: "0.85rem" }}>
                                        <span style={{ flex: 1 }}>Alleen boekingen via <strong>{kanaalFilter}</strong></span>
                                        <button onClick={() => setKanaalFilter(null)} style={{ border: "none", background: "white", color: "#4a5a70", borderRadius: "14px", padding: "3px 10px", cursor: "pointer", fontSize: "0.8rem", fontWeight: "bold" }}>✕ Filter wissen</button>
                                    </div>
                                )}
                                {!gastFilter && annuleringFilter && (
                                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", padding: "8px 12px", borderRadius: "8px", backgroundColor: "#fde8e6", color: "#a3352a", fontSize: "0.85rem" }}>
                                        <span style={{ flex: 1 }}>Alleen boekingen die <strong>geannuleerd zijn in Voyando</strong></span>
                                        <button onClick={() => setAnnuleringFilter(false)} style={{ border: "none", background: "white", color: "#a3352a", borderRadius: "14px", padding: "3px 10px", cursor: "pointer", fontSize: "0.8rem", fontWeight: "bold" }}>✕ Filter wissen</button>
                                    </div>
                                )}

                                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                    {bookings.filter(b => !(b as any).isTest).sort((a, b) => (((b as any).isTest ? 1 : 0) - ((a as any).isTest ? 1 : 0)) || a.checkOut.localeCompare(b.checkOut)).filter(b => verblijvenVanGast ? verblijvenVanGast.has(b.id) : (kanaalFilter || annuleringFilter) ? pastBijLabelFilter(b) && (bookingFilter === "alle" || (new Date(b.checkOut + "T12:00:00") < new Date()) === (bookingFilter === "verlopen")) : ((b as any).isTest || bookingFilter === "alle" || (new Date(b.checkOut + "T12:00:00") < new Date()) === (bookingFilter === "verlopen"))).filter(b => { const q = bookingSearch.trim().toLowerCase(); return !!verblijvenVanGast || (b as any).isTest || !q || b.guestName.toLowerCase().includes(q) || b.id.toLowerCase().includes(q); }).map((booking) => {
                                        const shareUrl = `${window.location.origin}/b/${booking.id}`;
                                        const isEditing = editingId === booking.id;
                                        const isTestBooking = !!(booking as any).isTest;
                                        const isExpired = !isTestBooking && new Date(booking.checkOut + "T12:00:00") < new Date();
                                        const reg = (booking as any).nachtregistratie;
                                        const regStatus: "leeg" | "ingevuld" | "verstuurd" = !reg ? "leeg" : reg.status;
                                        const regBadge = {
                                            leeg: { label: "📋 Formulier leeg", bg: "#f0f0f0", color: "#888" },
                                            ingevuld: { label: "📋 Ingevuld", bg: "#fef3c7", color: "#92400e" },
                                            verstuurd: { label: "📋 Verstuurd ✓", bg: "#dcfce7", color: "#166534" },
                                        }[regStatus];
                                        const isRegExpanded = expandedRegId === booking.id;
                                        const beurt = schoonmaak?.beurten.find(b => b.automatisch && b.bookingId === booking.id);
                                        const isSchoonmaakOpen = !!beurt && expandedSchoonmaakId === booking.id;
                                        const schoonmakerNaam = beurt?.schoonmakerId ? schoonmaak?.schoonmakers.find(s => s.id === beurt.schoonmakerId)?.naam : undefined;
                                        const voy = (booking as any).voyando;
                                        const isGeannuleerd = !!(booking as any).geannuleerd || (!!voy && voy.status !== "accepted");
                                        const afwijking = wijktAf(booking);
                                        const magWeg = !isTestBooking && (!voy || voy.status !== "accepted");
                                        const personen = voy ? (voy.volwassenen || 0) + (voy.kinderen || 0) : 0;
                                        return (
                                            <div key={booking.id} id={`boeking-${booking.id}`} style={{ padding: "12px", backgroundColor: gemarkeerdId === booking.id ? "#f0f7e6" : isExpired && !isEditing ? "#fafafa" : "white", borderRadius: "8px", border: isEditing || gemarkeerdId === booking.id ? "1px solid #4A5D23" : isExpired ? "1px solid #e0e0e0" : "1px solid #eee", boxShadow: gemarkeerdId === booking.id ? "0 0 0 3px rgba(74,93,35,0.18)" : "none", opacity: isExpired && !isEditing && gemarkeerdId !== booking.id ? 0.75 : 1, transition: "opacity 0.2s, background-color 0.6s, box-shadow 0.6s", scrollMarginTop: "80px" }}>
                                                {/* Rij 1: naam, periode en acties */}
                                                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                                    <button
                                                        onClick={() => {
                                                            const ietsOpen = isRegExpanded || isSchoonmaakOpen;
                                                            setExpandedRegId(ietsOpen ? null : booking.id);
                                                            setExpandedSchoonmaakId(ietsOpen || !beurt ? null : booking.id);
                                                        }}
                                                        title={isRegExpanded || isSchoonmaakOpen ? "Inklappen" : "Formulier en schoonmaak openen"}
                                                        style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.9rem", color: "#4A5D23", padding: "0 2px", width: "16px", transform: isRegExpanded || isSchoonmaakOpen ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}
                                                    >▶</button>
                                                    <div style={{ flex: "1 1 0", minWidth: "150px", display: "flex", alignItems: "baseline", columnGap: "10px", rowGap: "2px", flexWrap: "wrap" }}>
                                                        <strong style={{ color: isExpired ? "#999" : "#333", fontSize: "1rem" }}>{booking.guestName}</strong>
                                                        {!isEditing && (
                                                            <span style={{ fontSize: "0.82rem", color: isExpired ? "#aaa" : "#777", whiteSpace: "nowrap" }}>
                                                                {periodeKort(booking.checkIn, booking.checkOut)}
                                                                {!voy && booking.language && booking.language !== "nl" && <span style={{ marginLeft: "6px" }}>{vlagVan(booking.language)}</span>}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div style={{ display: "flex", gap: "6px", marginLeft: "auto" }}>
                                                        {isEditing ? (
                                                            <>
                                                                <button onClick={handleSaveBooking} disabled={isSaving} style={{ ...rijKnop, backgroundColor: "#4A5D23", color: "white", fontWeight: "bold" }}>Opslaan</button>
                                                                <button onClick={() => setEditingId(null)} style={{ ...rijKnop, backgroundColor: "#f5f5f5", color: "#555", border: "1px solid #ddd" }}>Annuleer</button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                {voy ? (
                                                                    <select value={booking.language || "nl"} onChange={e => handleTaal(booking, e.target.value)} disabled={isSaving} title="Weergavetaal van de gastpagina" style={{ ...rijKnop, backgroundColor: "white", border: "1px solid #ccc", padding: "4px 6px" }}>
                                                                        {TALEN.map(t => <option key={t.code} value={t.code}>{t.vlag} {t.naam}</option>)}
                                                                    </select>
                                                                ) : (
                                                                    <button onClick={() => { setEditingId(booking.id); setEditValues({ checkIn: booking.checkIn, checkOut: booking.checkOut, language: booking.language || "nl", bookingNumber: booking.id }); }} style={rijKnop}>Bewerk</button>
                                                                )}
                                                                <button onClick={() => !isExpired && copyToClipboard(shareUrl, booking.id)} disabled={isExpired} title={isExpired ? "Verlopen boeking" : shareUrl} style={{ ...rijKnop, backgroundColor: isExpired ? "#f0f0f0" : copiedId === booking.id ? "#4A5D23" : "#e0e0e0", color: isExpired ? "#bbb" : copiedId === booking.id ? "white" : "#333", cursor: isExpired ? "not-allowed" : "pointer", fontWeight: "bold", transition: "all 0.2s" }}>{copiedId === booking.id ? "✓ Gekopieerd" : "Kopieer link"}</button>
                                                                {magWeg && <button onClick={() => handleRemoveBooking(booking.id)} style={{ ...rijKnop, backgroundColor: "#fee", color: "#c00", border: "1px solid #ecc" }}>Verwijder</button>}
                                                            </>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Rij 2: statuslabels en link */}
                                                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginTop: "8px", marginBottom: isEditing ? "12px" : 0, paddingLeft: "24px" }}>
                                                    <button onClick={() => setExpandedRegId(isRegExpanded ? null : booking.id)} title="Nachtregistratieformulier" style={{ ...labelKnop, backgroundColor: regBadge.bg, color: regBadge.color, border: isRegExpanded ? "1px solid currentColor" : "1px solid transparent" }}>{regBadge.label}</button>
                                                    {beurt && (
                                                        <button onClick={() => setExpandedSchoonmaakId(isSchoonmaakOpen ? null : booking.id)} title="Schoonmaak na vertrek" style={{ ...labelKnop, backgroundColor: STATUS_LABEL[beurt.status].bg, color: STATUS_LABEL[beurt.status].color, border: isSchoonmaakOpen ? "1px solid currentColor" : "1px solid transparent" }}>
                                                            🧹 {schoonmakerNaam ? `${schoonmakerNaam} · ` : ""}{STATUS_LABEL[beurt.status].label}
                                                        </button>
                                                    )}
                                                    {isExpired && !isEditing && <span style={{ ...labelKnop, cursor: "default", backgroundColor: "#f0f0f0", color: "#999", border: "1px solid transparent" }}>Verlopen</span>}
                                                    {isTestBooking && <span style={{ ...labelKnop, cursor: "default", backgroundColor: "#4A5D23", color: "white", border: "1px solid transparent" }}>🧪 Testboeking</span>}
                                                    {voy && <button type="button" onClick={() => { const k = kanaalNaam(voy.kanaal); setGastFilter(null); setKanaalFilter(kanaalFilter === k ? null : k); }} title={["Klik om te filteren op " + kanaalNaam(voy.kanaal), voy.babys ? `${voy.babys} baby${voy.babys > 1 ? "'s" : ""}: bedje klaarzetten` : "", voy.huisdieren ? `${voy.huisdieren} huisdier${voy.huisdieren > 1 ? "en" : ""}` : ""].filter(Boolean).join(" · ")} style={{ ...labelKnop, cursor: "pointer", backgroundColor: "#eef2f7", color: "#4a5a70", border: kanaalFilter === kanaalNaam(voy.kanaal) ? "1px solid #4a5a70" : "1px solid transparent" }}>{kanaalNaam(voy.kanaal)}{personen ? ` · ${personen} pers.` : ""}{voy.babys ? ` · 👶${voy.babys > 1 ? "×" + voy.babys : ""}` : ""}{voy.huisdieren ? " · 🐾" : ""}</button>}
                                                    {eerder.has(booking.id) && <button type="button" onClick={() => { setKanaalFilter(null); setAnnuleringFilter(false); setGastFilter(gastFilter === booking.id ? null : booking.id); }} title={"Klik voor alle verblijven van deze gast\n" + eerder.get(booking.id)!.map(e => `${e.guestName}: ${formatDatumNL(e.checkIn)} t/m ${formatDatumNL(e.checkOut)}`).join("\n")} style={{ ...labelKnop, cursor: "pointer", backgroundColor: "#ede9fe", color: "#5b21b6", border: gastFilter === booking.id ? "1px solid #5b21b6" : "1px solid transparent" }}>🔁 Was hier eerder · {eerder.get(booking.id)!.length === 1 ? formatDatumNL(eerder.get(booking.id)![0].checkIn).slice(3) : `${eerder.get(booking.id)!.length}×`}</button>}
                                                    {isGeannuleerd && <button type="button" onClick={() => { setGastFilter(null); setAnnuleringFilter(!annuleringFilter); }} title="Klik voor alle geannuleerde boekingen" style={{ ...labelKnop, cursor: "pointer", backgroundColor: "#fde8e6", color: "#a3352a", border: annuleringFilter ? "1px solid #a3352a" : "1px solid transparent" }}>Geannuleerd in Voyando</button>}
                                                    {!isExpired && !isTestBooking && !isGeannuleerd && (() => {
                                                        const nummer = waNummer(telefoonVan(booking, phone));
                                                        const isMobiel = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
                                                        const tekst = berichtTekst(booking, whatsappSjabloon(booking.language, whatsappTekst, whatsappVertaald), shareUrl);
                                                        const gestuurd = whatsappGestuurd[booking.id];
                                                        const titel = (nummer ? `WhatsApp naar +${nummer}` : "Geen bruikbaar nummer: kies het contact in WhatsApp en plak de tekst (staat na de klik op het klembord)") + "\n\n" + tekst;
                                                        return (
                                                            <a href={waUrl(nummer, tekst, !isMobiel)} {...(isMobiel ? { target: "_blank", rel: "noreferrer" } : {})} title={titel}
                                                                onClick={() => { navigator.clipboard?.writeText(tekst).catch(() => {}); markeerWhatsapp(booking.id).then(r => { if (r.success && r.op) setWhatsappGestuurd(g => ({ ...g, [booking.id]: r.op! })); }); }}
                                                                style={{ ...labelKnop, textDecoration: "none", backgroundColor: gestuurd ? "#f0f0f0" : nummer ? "#25D366" : "#c62828", color: gestuurd ? "#555" : "white", border: "1px solid transparent" }}>
                                                                💬 {gestuurd ? `gestuurd ${new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "2-digit", month: "2-digit" }).format(new Date(gestuurd))}` : "WhatsApp"}{!nummer && !gestuurd ? " ⚠" : ""}
                                                            </a>
                                                        );
                                                    })()}
                                                    {afwijking && !isGeannuleerd && <button onClick={() => handleNeemOver(booking)} title="Klik om de datums uit Voyando over te nemen" style={{ ...labelKnop, backgroundColor: "#fef3c7", color: "#92400e", border: "1px solid #f0d58a" }}>⚠ Voyando: {formatDatumNL(voy.checkIn)} t/m {formatDatumNL(voy.checkOut)} · neem over</button>}
                                                    <a href={shareUrl} target="_blank" rel="noreferrer" title={shareUrl} style={{ marginLeft: "auto", fontSize: "0.78rem", color: isExpired ? "#bbb" : "#4A5D23", textDecoration: isExpired ? "line-through" : "none", whiteSpace: "nowrap" }}>/b/{booking.id} ↗</a>
                                                </div>

                                                {isEditing ? (
                                                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                                                        <div style={{ flex: "1 1 130px" }}>
                                                            <label style={{ display: "block", fontSize: "0.78rem", color: "#555", marginBottom: "4px" }}>Boekingsnummer</label>
                                                            <input type="text" value={editValues.bookingNumber} onChange={e => setEditValues(v => ({ ...v, bookingNumber: e.target.value }))} placeholder="Bijv: 12345 (Voyando)" style={{ width: "100%", padding: "6px 8px", borderRadius: "6px", border: "1px solid #ccc", fontSize: "0.85rem" }} />
                                                        </div>
                                                        <DatumBereik
                                                            aankomst={editValues.checkIn}
                                                            vertrek={editValues.checkOut}
                                                            onChange={(a, v) => setEditValues(w => ({ ...w, checkIn: a, checkOut: v }))}
                                                            labelStyle={{ display: "block", fontSize: "0.78rem", color: "#555", marginBottom: "4px" }}
                                                            veldStyle={{ width: "100%", padding: "6px 8px", borderRadius: "6px", border: "1px solid #ccc", fontSize: "0.85rem" }}
                                                            flex="1 1 130px"
                                                        />
                                                        <div style={{ flex: "1 1 130px" }}>
                                                            <label style={{ display: "block", fontSize: "0.78rem", color: "#555", marginBottom: "4px" }}>Taal</label>
                                                            <select value={editValues.language} onChange={e => setEditValues(v => ({ ...v, language: e.target.value }))} style={{ width: "100%", padding: "6px 8px", borderRadius: "6px", border: "1px solid #ccc", backgroundColor: "white", fontSize: "0.85rem" }}>
                                                                {TALEN.map(t => <option key={t.code} value={t.code}>{t.vlag} {t.naam}</option>)}
                                                            </select>
                                                        </div>
                                                    </div>
                                                ) : null}
                                                {isRegExpanded && (
                                                    <NachtregistratieAdminPanel
                                                        key={`${booking.id}-${regStatus}`}
                                                        booking={booking as any}
                                                        onSaved={refreshBookings}
                                                        setToast={setSaveMessage}
                                                        eigenNummer={phone}
                                                    />
                                                )}
                                                {isSchoonmaakOpen && schoonmaak && (
                                                    <BeurtPaneel
                                                        key={beurt!.bijgewerkt}
                                                        beurt={beurt}
                                                        schoonmakers={schoonmaak.schoonmakers}
                                                        boekingen={schoonmaak.boekingen}
                                                        instellingen={schoonmaak.instellingen}
                                                        onSaved={herlaadSchoonmaak}
                                                        onClose={() => setExpandedSchoonmaakId(null)}
                                                        toon={toonMelding}
                                                    />
                                                )}
                                            </div>
                                        )
                                    })}
                                    {bookings.length === 0 && <p style={{ fontSize: "0.9rem", color: "#888", fontStyle: "italic" }}>Geen boekingen gevonden.</p>}
                                </div>

                                <details open={voyando ? !voyando.actief : false} style={{ marginTop: "16px", backgroundColor: "white", padding: "12px 15px", borderRadius: "8px", border: "1px solid #ccc" }}>
                                    <summary style={{ fontSize: "0.95rem", color: "#333", cursor: "pointer", fontWeight: "bold" }}>{voyando?.actief ? "Losse link aanmaken (zonder Voyando-boeking)" : "Nieuwe Link Aanmaken"}</summary>
                                    {voyando?.actief && <p style={{ fontSize: "0.8rem", color: "#777", margin: "8px 0 0" }}>Voor familie, een schoonmaakster of een proeflink. Een gewone boeking hoef je hier niet in te voeren.</p>}
                                    <div style={{ height: "10px" }} />
                                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                                        <div style={{ flex: "1 1 200px" }}>
                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Naam Gast</label>
                                            <input type="text" value={newGuestName} onChange={e => setNewGuestName(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="Bijv: Jan & Mien" />
                                        </div>
                                        {!voyando?.actief && (
                                        <div style={{ flex: "1 1 140px" }}>
                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Boekingsnummer</label>
                                            <input type="text" value={newBookingNumber} onChange={e => setNewBookingNumber(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="Voyando-nr" />
                                        </div>
                                        )}
                                        <DatumBereik
                                            aankomst={newCheckIn}
                                            vertrek={newCheckOut}
                                            onChange={(a, v) => { setNewCheckIn(a); setNewCheckOut(v); }}
                                            labelStyle={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}
                                            veldStyle={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }}
                                        />
                                        <div style={{ flex: "1 1 120px" }}>
                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Weergavetaal</label>
                                            <select value={newLanguage} onChange={e => setNewLanguage(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc", backgroundColor: "white" }}>
                                                {TALEN.map(t => <option key={t.code} value={t.code}>{t.vlag} {t.naam}</option>)}
                                            </select>
                                        </div>
                                    </div>
                                    <button onClick={handleAddBooking} disabled={isSaving} style={{ marginTop: "15px", backgroundColor: "#4A5D23", color: "white", padding: "10px 20px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>+ Genereer Link</button>
                                </details>
                            </div>
                        </details>

                        {/* Sectie: Schoonmaak */}
                        <details className="sectie" style={{ border: "1px solid #4A5D23", borderRadius: "12px", padding: "14px 18px", backgroundColor: "#fcfefc" }}>
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#4A5D23", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>
                                🧹 Schoonmaak
                                {!!schoonmaak?.beurten.filter(b => b.status === "afgekeurd").length && (
                                    <span style={{ marginLeft: "10px", fontSize: "0.75rem", backgroundColor: "#fee2e2", color: "#b91c1c", padding: "2px 10px", borderRadius: "10px", verticalAlign: "middle" }}>
                                        {schoonmaak.beurten.filter(b => b.status === "afgekeurd").length} afgekeurd
                                    </span>
                                )}
                            </summary>
                            <SchoonmaakSectie data={schoonmaak} herlaad={herlaadSchoonmaak} toon={toonMelding} />
                        </details>

                        <div className="groepskop" style={{ marginTop: "14px" }}>Gast-app inrichten</div>
                        {/* Sectie: Algemeen */}
                        <details className="sectie inrichten" style={{ border: "1px solid #eee", borderRadius: "12px", padding: "14px 18px" }}>
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#333", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>🏡 Algemene Informatie</summary>
                            <div style={{ display: "flex", flexDirection: "column", gap: "15px", marginTop: "15px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>Naam Huisje</label>
                                    <input type="text" value={propName} onChange={e => setPropName(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                </div>
                                <div style={{ display: "flex", gap: "10px" }}>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>Naam Host(s)</label>
                                        <input type="text" value={hostName} onChange={e => setHostName(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>WhatsApp Nummer</label>
                                        <input type="text" value={phone} onChange={e => setPhone(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                    </div>
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>Header Afbeelding (bovenaan de app)</label>
                                    <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                                        {headerImage && (
                                            <img src={imagePreviewUrls[headerImage] || `/${headerImage}`} alt="Preview" style={{ width: "120px", height: "120px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />
                                        )}
                                        <select value={headerImage} onChange={e => setHeaderImage(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc", outline: "none" }}>
                                            <option value="">-- Geen afbeelding --</option>
                                            {availableImages.map((img, i) => (
                                                <option key={i} value={img}>{img}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>Subtitel (boven de naam, bijv. "Welkom terug")</label>
                                    <input type="text" value={subtitle} onChange={e => setSubtitle(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>Sleutelcode <span style={{ fontSize: "0.8rem", color: "#888", fontWeight: "normal" }}>(beschikbaar als <code>@sleutelcode</code>)</span></label>
                                    <input type="text" value={keyCode} onChange={e => setKeyCode(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="Bijv: 1234#" />
                                </div>
                                <div style={{ borderTop: "1px solid #eee", paddingTop: "15px", display: "flex", flexDirection: "column", gap: "15px" }}>
                                    <p style={{ fontSize: "0.85rem", color: "#666", margin: 0 }}>📋 Voor het nachtregistratieformulier van 't Veluws Hof: Naam Huisje en WhatsApp Nummer hierboven gaan ook mee als verhuurdergegevens in de PDF naar de camping.</p>
                                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                                        <div style={{ flex: "1 1 220px" }}>
                                            <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>Staanplaats accommodatie</label>
                                            <input type="text" value={staanplaats} onChange={e => setStaanplaats(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                        </div>
                                        <div style={{ flex: "1 1 220px" }}>
                                            <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>E-mailadres camping (ontvanger nachtregistratie)</label>
                                            <input type="email" value={campingEmail} onChange={e => setCampingEmail(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                        </div>
                                    </div>
                                </div>
                                <div style={{ borderTop: "1px solid #eee", paddingTop: "15px" }}>
                                    <label style={{ display: "block", fontSize: "0.9rem", color: "#555", marginBottom: "5px" }}>💬 WhatsApp-bericht aan de gast</label>
                                    <textarea value={whatsappTekst} onChange={e => setWhatsappTekst(e.target.value)} rows={4} placeholder={STANDAARD_WHATSAPP_TEKST} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc", fontFamily: "inherit", fontSize: "0.9rem", resize: "vertical" }} />
                                    <p style={{ fontSize: "0.8rem", color: "#888", margin: "4px 0 0" }}>Gaat mee met de knop 💬 WhatsApp bij een boeking. Leeg = de grijze voorbeeldtekst. Plaatshouders: <code>@voornaam</code>, <code>@naamgast</code>, <code>@link</code> (link naar de app van de gast), <code>@aankomst</code>, <code>@vertrek</code>. Andere talen komen uit de vertaalknop: na een wijziging opnieuw vertalen.</p>
                                </div>
                                <button onClick={handleSaveGeneral} disabled={isSaving} style={{ alignSelf: "flex-end", backgroundColor: "#333", color: "white", padding: "10px 20px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>Opslaan</button>
                            </div>
                        </details>

                        {/* Sectie: Home Items */}
                        <details className="sectie inrichten" style={{ border: "1px solid #eee", borderRadius: "12px", padding: "14px 18px" }}>
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#333", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>📱 Home Pagina Items (Uw verblijf)</summary>
                            <div style={{ marginTop: "15px" }}>
                                <p style={{ fontSize: "0.85rem", color: "#666", marginBottom: "15px" }}>Variabelen: <code>@aankomst</code>, <code>@vertrek</code>, <code>@naamgast</code>, <code>@sleutelcode</code>.</p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={makeDragEnd(insights, setInsights)}>
                                        <SortableContext items={insights.map((_, i) => `item-${i}`)} strategy={verticalListSortingStrategy}>
                                            {insights.map((item, idx) => (
                                                <SortableItem key={`insight-${idx}`} id={`item-${idx}`} accent={accentVanTegel(item)} titel={item.title} oog={{ tekst: samenvattingZichtbaarheid(item), inhoud: (
                                                        <div>
                                                        <div style={{ fontSize: "0.75rem", color: "#777", marginBottom: "6px" }}>Zichtbaar in fase</div>
                                                        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "8px" }}>
                                                            {FASES_VOOR_TEGELS.map(f => {
                                                                const actief = fasesVanTegel(item).includes(f);
                                                                return (
                                                                    <label key={f} style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.8rem", color: actief ? "#333" : "#999", cursor: "pointer", userSelect: "none" }}>
                                                                        <input type="checkbox" checked={actief} style={{ accentColor: "#4A5D23" }} onChange={e => {
                                                                            const n = [...insights];
                                                                            const huidig = fasesVanTegel(item);
                                                                            const volgende = e.target.checked ? [...huidig, f] : huidig.filter(x => x !== f);
                                                                            n[idx] = { ...n[idx], fases: FASES_VOOR_TEGELS.filter(x => volgende.includes(x)), visibility: undefined };
                                                                            setInsights(n);
                                                                        }} />
                                                                        {TEST_FASES.find(tf => tf.waarde === f)?.label || f}
                                                                    </label>
                                                                );
                                                            })}
                                                        </div>
                                                        <div style={{ fontSize: "0.75rem", color: "#777", marginBottom: "6px" }}>Zichtbaar op</div>
                                                        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "8px" }}>
                                                            {([["toonMobiel", "Mobiel", toontOpMobiel(item)], ["toonDesktop", "Desktop", toontOpDesktop(item)]] as const).map(([veld, label, actief]) => (
                                                                <label key={veld} style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.8rem", color: actief ? "#333" : "#999", cursor: "pointer", userSelect: "none" }}>
                                                                    <input type="checkbox" checked={actief} style={{ accentColor: "#4A5D23" }} onChange={e => {
                                                                        const n = [...insights];
                                                                        n[idx] = { ...n[idx], [veld]: e.target.checked, hideOnMobile: undefined };
                                                                        setInsights(n);
                                                                    }} />
                                                                    {label}
                                                                </label>
                                                            ))}
                                                        </div>
                                                        <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.8rem", color: isUitgelicht(item) ? "#4A5D23" : "#999", cursor: "pointer", userSelect: "none", borderTop: "1px solid #e8e5da", paddingTop: "8px", marginBottom: "2px" }}>
                                                            <input type="checkbox" checked={isUitgelicht(item)} style={{ accentColor: "#4A5D23" }} onChange={e => {
                                                                const n = [...insights];
                                                                n[idx] = { ...n[idx], uitgelicht: e.target.checked };
                                                                setInsights(n);
                                                            }} />
                                                            ✨ Uitlichten (groene tegel)
                                                        </label>
                                                        <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.8rem", color: vraagtOmNachtregistratie(item) ? "#b3362a" : "#999", cursor: "pointer", userSelect: "none", borderTop: "1px solid #e8e5da", paddingTop: "8px" }}>
                                                            <input type="checkbox" checked={vraagtOmNachtregistratie(item)} style={{ accentColor: "#b3362a" }} onChange={e => {
                                                                const n = [...insights];
                                                                const iconNogNietGezet = !n[idx].icon || n[idx].icon === "icons/default.png";
                                                                n[idx] = {
                                                                    ...n[idx],
                                                                    alleenLegeNachtregistratie: e.target.checked,
                                                                    visibility: undefined,
                                                                    icon: e.target.checked && iconNogNietGezet ? "icons/clipboard.svg" : n[idx].icon,
                                                                };
                                                                setInsights(n);
                                                            }} />
                                                            📋 Alleen zolang de nachtregistratie nog niet is ingevuld (rode tegel)
                                                        </label>
                                                    </div>
                                                ) }}>
                                                    <button onClick={() => setInsights(insights.filter((_, i) => i !== idx))} style={{ position: "absolute", top: "10px", right: "10px", backgroundColor: "#d9534f", color: "white", border: "none", borderRadius: "4px", padding: "5px 10px", cursor: "pointer", fontSize: "0.8rem" }}>X Verwijder</button>


                                                    <div style={{ display: "flex", gap: "10px", marginBottom: "10px", marginTop: "5px" }}>
                                                        <div style={{ flex: 1 }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Titel</label>
                                                            <input type="text" value={item.title} onChange={e => { const n = [...insights]; n[idx].title = e.target.value; setInsights(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                                        </div>
                                                        <div style={{ flex: 1 }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Icoon</label>
                                                            <select value={item.icon} onChange={e => { const n = [...insights]; n[idx].icon = e.target.value; setInsights(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc", outline: "none" }}>
                                                                <option value={item.icon}>{item.icon} (huidig)</option>
                                                                {availableIcons.map((ic, i) => <option key={i} value={ic}>{ic}</option>)}
                                                            </select>
                                                        </div>
                                                    </div>

                                                    <div style={{ marginBottom: "10px" }}>
                                                        <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Afbeelding</label>
                                                        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                                                            {item.image && (
                                                                <img src={imagePreviewUrls[item.image || ""] || `/${item.image}`} alt="Preview" style={{ width: "120px", height: "120px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />
                                                            )}
                                                            <select value={item.image || ""} onChange={e => { const n = [...insights]; n[idx] = { ...n[idx], image: e.target.value }; setInsights(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc", outline: "none" }}>
                                                                <option value="">-- Geen afbeelding --</option>
                                                                {availableImages.map((img, i) => {
                                                                    const name = img.split('/').pop() || '';
                                                                    const nameWithoutExt = name.replace(/\.[^/.]+$/, "");
                                                                    return <option key={i} value={img}>{nameWithoutExt}</option>;
                                                                })}
                                                            </select>
                                                        </div>
                                                    </div>

                                                    <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Bodytekst</label>
                                                    <textarea value={item.subtitle} onChange={e => { const n = [...insights]; n[idx].subtitle = e.target.value; setInsights(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc", minHeight: "60px", fontFamily: "inherit" }} />

                                                    <details style={{ marginTop: "10px", backgroundColor: "#f8f7f2", borderRadius: "8px", padding: "12px" }}>
                                                        <summary style={{ cursor: "pointer", fontWeight: "bold", fontSize: "0.85rem", color: "#4A5D23" }}>📄 Detailpagina (klik om te bewerken)</summary>
                                                        <p style={{ fontSize: "0.75rem", color: "#888", margin: "8px 0" }}>Als je hier content invult, wordt het item klikbaar in de app en opent het een detailpagina.</p>
                                                        <RichTextEditor content={item.detailContent || ""} onChange={html => { const n = [...insights]; n[idx].detailContent = html; setInsights(n); }} images={availableImages} />
                                                    </details>

                                                    <details style={{ marginTop: "10px", backgroundColor: "#f8f7f2", borderRadius: "8px", padding: "12px" }}>
                                                        <summary style={{ cursor: "pointer", fontWeight: "bold", fontSize: "0.85rem", color: "#4A5D23" }}>
                                                            🪜 Stappenplan {item.stappen && item.stappen.length > 0 ? `(${item.stappen.length} stappen)` : "(leeg)"}
                                                        </summary>
                                                        <p style={{ fontSize: "0.75rem", color: "#888", margin: "8px 0" }}>
                                                            Genummerde stappen met een tekening ernaast, onder de detailpagina. De tekst wordt automatisch meevertaald naar Engels en Duits.
                                                        </p>
                                                        {(item.stappen || []).map((stap, sIdx) => {
                                                            const wijzig = (velden: Partial<{ image: string, tekst: string, volleBreedte: boolean }>) => {
                                                                const n = [...insights];
                                                                const lijst = [...(n[idx].stappen || [])];
                                                                lijst[sIdx] = { ...lijst[sIdx], ...velden };
                                                                n[idx] = { ...n[idx], stappen: lijst };
                                                                setInsights(n);
                                                            };
                                                            const verplaats = (richting: number) => {
                                                                const n = [...insights];
                                                                const lijst = [...(n[idx].stappen || [])];
                                                                const doel = sIdx + richting;
                                                                if (doel < 0 || doel >= lijst.length) return;
                                                                [lijst[sIdx], lijst[doel]] = [lijst[doel], lijst[sIdx]];
                                                                n[idx] = { ...n[idx], stappen: lijst };
                                                                setInsights(n);
                                                            };
                                                            return (
                                                                <div key={sIdx} style={{ display: "flex", gap: "10px", alignItems: "flex-start", backgroundColor: "white", border: "1px solid #e5e2d8", borderRadius: "8px", padding: "10px", marginBottom: "8px" }}>
                                                                    {stap.image && (
                                                                        <img src={imagePreviewUrls[stap.image] || `/${stap.image}`} alt="" style={{ width: "84px", height: "68px", objectFit: "contain", flexShrink: 0, backgroundColor: "#faf9f5", borderRadius: "6px" }} />
                                                                    )}
                                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                                        <select value={stap.image || ""} onChange={e => wijzig({ image: e.target.value })} style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #ccc", fontSize: "0.8rem", marginBottom: "6px" }}>
                                                                            <option value="">-- Geen tekening --</option>
                                                                            {availableImages.map((img, i) => {
                                                                                const naam = (img.split('/').pop() || '').replace(/\.[^/.]+$/, "");
                                                                                return <option key={i} value={img}>{naam}</option>;
                                                                            })}
                                                                        </select>
                                                                        <textarea value={stap.tekst || ""} onChange={e => wijzig({ tekst: e.target.value })} placeholder="Tekst bij deze stap" style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #ccc", minHeight: "52px", fontFamily: "inherit", fontSize: "0.85rem" }} />
                                                                        <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.75rem", color: "#888", marginTop: "5px", cursor: "pointer", userSelect: "none" }}>
                                                                            <input type="checkbox" checked={!!stap.volleBreedte} onChange={e => wijzig({ volleBreedte: e.target.checked })} />
                                                                            Volle breedte
                                                                        </label>
                                                                    </div>
                                                                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", flexShrink: 0 }}>
                                                                        <button onClick={() => verplaats(-1)} disabled={sIdx === 0} style={{ border: "1px solid #ddd", backgroundColor: "white", borderRadius: "4px", cursor: sIdx === 0 ? "default" : "pointer", padding: "2px 7px", opacity: sIdx === 0 ? 0.35 : 1 }}>↑</button>
                                                                        <button onClick={() => verplaats(1)} disabled={sIdx === (item.stappen || []).length - 1} style={{ border: "1px solid #ddd", backgroundColor: "white", borderRadius: "4px", cursor: "pointer", padding: "2px 7px", opacity: sIdx === (item.stappen || []).length - 1 ? 0.35 : 1 }}>↓</button>
                                                                        <button onClick={() => { const n = [...insights]; n[idx] = { ...n[idx], stappen: (n[idx].stappen || []).filter((_, i) => i !== sIdx) }; setInsights(n); }} style={{ border: "none", backgroundColor: "#f7e2e0", color: "#c0392b", borderRadius: "4px", cursor: "pointer", padding: "2px 7px" }}>✕</button>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                        <button onClick={() => { const n = [...insights]; n[idx] = { ...n[idx], stappen: [...(n[idx].stappen || []), { image: "", tekst: "" }] }; setInsights(n); }} style={{ backgroundColor: "#e0e0e0", color: "#333", padding: "7px 14px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold", fontSize: "0.8rem" }}>+ Stap toevoegen</button>
                                                    </details>

                                                    <details style={{ marginTop: "10px", backgroundColor: "#f8f7f2", borderRadius: "8px", padding: "12px" }}>
                                                        <summary style={{ cursor: "pointer", fontWeight: "bold", fontSize: "0.85rem", color: "#4A5D23" }}>
                                                            👆 Interactief onderdeel ({INTERACTIEVE_ONDERDELEN.find(o => o.id === item.interactief)?.naam || "geen"}{INTERACTIEVE_ONDERDELEN.find(o => o.id === item.interactief)?.beperking ? " · alleen NL, breed scherm" : ""})
                                                        </summary>
                                                        <p style={{ fontSize: "0.75rem", color: "#888", margin: "8px 0" }}>
                                                            Staat onderaan de detailpagina onder de kop "Probeer het zelf". De teksten staan klaar in alle gasttalen.
                                                        </p>
                                                        <select value={item.interactief || ""} onChange={e => { const n = [...insights]; n[idx] = { ...n[idx], interactief: e.target.value }; setInsights(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc", fontSize: "0.85rem" }}>
                                                            <option value="">-- Geen --</option>
                                                            {INTERACTIEVE_ONDERDELEN.map(o => <option key={o.id} value={o.id}>{o.naam}{o.beperking ? " (alleen NL, breed scherm)" : ""}</option>)}
                                                        </select>
                                                        {INTERACTIEVE_ONDERDELEN.filter(o => o.id === item.interactief).map(o => (
                                                            <div key={o.id}>
                                                                <p style={{ fontSize: "0.75rem", color: "#888", margin: "8px 0 0" }}>{o.uitleg}</p>
                                                                {o.beperking && <p style={{ fontSize: "0.8rem", color: "#8a5a00", backgroundColor: "#fff4d6", border: "1px solid #f0d58a", borderRadius: "6px", padding: "8px 10px", margin: "8px 0 0" }}>⚠️ {o.beperking}</p>}
                                                            </div>
                                                        ))}
                                                        {item.interactief === "sleutelkastje" && !/\d/.test(keyCode) && (
                                                            <p style={{ fontSize: "0.8rem", color: "#b3362a", margin: "8px 0 0" }}>Er is nog geen sleutelcode ingevuld bij Algemene Informatie. Zonder code ziet de gast het kastje niet.</p>
                                                        )}
                                                    </details>
                                                </SortableItem>
                                            ))}
                                        </SortableContext>
                                    </DndContext>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                        <button onClick={() => setInsights([...insights, { title: "Nieuw", subtitle: "", icon: "icons/default.png", action: "none", detailContent: "", image: "", widgetCode: "" }])} style={{ backgroundColor: "#e0e0e0", color: "#333", padding: "10px 20px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>+ Item Toevoegen</button>
                                        <button onClick={handleSaveInsights} disabled={isSaving} style={{ backgroundColor: "#333", color: "white", padding: "10px 30px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>Opslaan</button>
                                    </div>
                                </div>
                            </div>
                        </details>

                        {/* Sectie: Videoinstructies */}
                        <details className="sectie inrichten" style={{ border: "1px solid #eee", borderRadius: "12px", padding: "14px 18px" }}>
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#333", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>🎥 Videoinstructies</summary>
                            <div style={{ display: "flex", flexDirection: "column", gap: "15px", marginTop: "15px" }}>
                                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={makeDragEnd(videos, setVideos)}>
                                    <SortableContext items={videos.map((_, i) => `item-${i}`)} strategy={verticalListSortingStrategy}>
                                        {videos.map((vid, idx) => (
                                            <SortableItem key={`vid-${idx}`} id={`item-${idx}`} titel={vid.title}>
                                                <button onClick={() => setVideos(videos.filter((_, i) => i !== idx))} style={{ position: "absolute", top: "10px", right: "10px", backgroundColor: "#d9534f", color: "white", border: "none", borderRadius: "4px", padding: "5px 10px", cursor: "pointer", fontSize: "0.8rem" }}>X Verwijder</button>

                                                <div style={{ display: "flex", gap: "10px", marginBottom: "10px", marginTop: "5px" }}>
                                                    <div style={{ flex: 1 }}>
                                                        <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Naam Video</label>
                                                        <input type="text" value={vid.title} onChange={e => { const n = [...videos]; n[idx].title = e.target.value; setVideos(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                                    </div>
                                                    <div style={{ flex: 1 }}>
                                                        <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Korte Beschrijving (Optioneel)</label>
                                                        <input type="text" value={vid.subtitle || ""} onChange={e => { const n = [...videos]; n[idx].subtitle = e.target.value; setVideos(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="Verdere uitleg over de video" />
                                                    </div>
                                                    <div style={{ flex: 0.8 }}>
                                                        <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Blad Decoratie</label>
                                                        <select value={vid.leafStyle || ['leaf-oak', 'leaf-maple', 'leaf-monstera', 'leaf-birch', 'leaf-chestnut', 'leaf-beech'][idx % 6]} onChange={e => { const n = [...videos]; n[idx].leafStyle = e.target.value; setVideos(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc", outline: "none" }}>
                                                            <option value="leaf-oak">🍂 Eikenblad (Herfst Bruin)</option>
                                                            <option value="leaf-maple">🍁 Esdoornblad (Warm Oranje)</option>
                                                            <option value="leaf-monstera">🌿 Monstera (Diepgroen)</option>
                                                            <option value="leaf-birch">🍃 Berkenblad (Zomer Groen)</option>
                                                            <option value="leaf-chestnut">🌰 Kastanjeblad (Zomer Groen)</option>
                                                            <option value="leaf-beech">🍁 Beukenblad (Diep Rood/Paars)</option>
                                                        </select>
                                                    </div>
                                                </div>

                                                <details style={{ marginBottom: "10px", backgroundColor: "#f9f9f9", padding: "10px", border: "1px solid #ddd", borderRadius: "6px" }}>
                                                    <summary style={{ fontSize: "0.85rem", color: "#555", cursor: "pointer", fontWeight: "bold", outline: "none" }}>🎛️ Blad Positie (Geavanceerd)</summary>
                                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "10px" }}>
                                                        {(() => {
                                                            const s = vid.leafStyle || ['leaf-oak', 'leaf-maple', 'leaf-monstera', 'leaf-birch', 'leaf-chestnut', 'leaf-beech'][idx % 6];
                                                            const defs = s === 'leaf-oak' ? { r: 200, s: 1, tx: -30, ty: 15 }
                                                                : s === 'leaf-birch' ? { r: 290, s: 1.2, tx: 0, ty: 15 }
                                                                    : s === 'leaf-beech' ? { r: 290, s: 1.2, tx: 0, ty: 15 }
                                                                        : { r: 0, s: 1, tx: 0, ty: 0 };
                                                            return (
                                                                <>
                                                                    <div>
                                                                        <label style={{ display: "block", fontSize: "0.75rem", color: "#666" }}>Rotatie: {vid.leafRotate ?? defs.r}°</label>
                                                                        <input type="range" min="0" max="360" value={vid.leafRotate ?? defs.r} onChange={e => { const n = [...videos]; n[idx].leafRotate = parseInt(e.target.value); setVideos(n); }} style={{ width: "100%", margin: "0" }} />
                                                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", color: "#999" }}><span>↶ Links</span><span>Rechts ↷</span></div>
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ display: "block", fontSize: "0.75rem", color: "#666" }}>Grootte: {vid.leafScale ?? defs.s}</label>
                                                                        <input type="range" min="0.5" max="2.5" step="0.1" value={vid.leafScale ?? defs.s} onChange={e => { const n = [...videos]; n[idx].leafScale = parseFloat(e.target.value); setVideos(n); }} style={{ width: "100%", margin: "0" }} />
                                                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", color: "#999" }}><span>Klein</span><span>Groot</span></div>
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ display: "block", fontSize: "0.75rem", color: "#666" }}>Horizontaal: {vid.leafTranslateX ?? defs.tx}%</label>
                                                                        <input type="range" min="-100" max="100" value={vid.leafTranslateX ?? defs.tx} onChange={e => { const n = [...videos]; n[idx].leafTranslateX = parseInt(e.target.value); setVideos(n); }} style={{ width: "100%", margin: "0" }} />
                                                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", color: "#999" }}><span>← Links</span><span>Rechts →</span></div>
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ display: "block", fontSize: "0.75rem", color: "#666" }}>Verticaal: {vid.leafTranslateY ?? defs.ty}%</label>
                                                                        <input type="range" min="-100" max="100" value={vid.leafTranslateY ?? defs.ty} onChange={e => { const n = [...videos]; n[idx].leafTranslateY = parseInt(e.target.value); setVideos(n); }} style={{ width: "100%", margin: "0" }} />
                                                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", color: "#999" }}><span>↑ Boven</span><span>Onder ↓</span></div>
                                                                    </div>
                                                                    <div style={{ gridColumn: "1 / -1", textAlign: "right" }}>
                                                                        {(vid.leafRotate !== undefined || vid.leafScale !== undefined || vid.leafTranslateX !== undefined || vid.leafTranslateY !== undefined) &&
                                                                            <button onClick={() => { const n = [...videos]; delete n[idx].leafRotate; delete n[idx].leafScale; delete n[idx].leafTranslateX; delete n[idx].leafTranslateY; setVideos(n); }} style={{ fontSize: "0.7rem", backgroundColor: "#fff", border: "1px solid #ccc", padding: "4px 8px", borderRadius: "4px", cursor: "pointer" }}>↺ Reset naar standaard</button>
                                                                        }
                                                                    </div>
                                                                </>
                                                            )
                                                        })()}
                                                    </div>
                                                </details>

                                                <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>YouTube URL</label>
                                                <input type="text" value={vid.url} onChange={e => { const n = [...videos]; n[idx].url = e.target.value; setVideos(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc", marginBottom: "10px" }} placeholder="https://youtube.com/..." />

                                                <div style={{ flex: 1 }}>
                                                    <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Thumbnail (uit `/public/images`)</label>
                                                    <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                                                        {vid.thumb && (
                                                            <img src={imagePreviewUrls[vid.thumb] || `/${vid.thumb}`} alt="Preview" style={{ width: "80px", height: "80px", borderRadius: "6px", objectFit: "cover", flexShrink: 0 }} />
                                                        )}
                                                        <select value={vid.thumb} onChange={e => { const n = [...videos]; n[idx].thumb = e.target.value; setVideos(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc", outline: "none" }}>
                                                            <option value="">-- Geen thumbnail --</option>
                                                            {availableImages.map((img, i) => {
                                                                const name = img.split('/').pop() || '';
                                                                const nameWithoutExt = name.replace(/\.[^/.]+$/, "");
                                                                return <option key={i} value={img}>{nameWithoutExt}</option>;
                                                            })}
                                                        </select>
                                                    </div>
                                                </div>
                                            </SortableItem>
                                        ))}
                                    </SortableContext>
                                </DndContext>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <button onClick={() => setVideos([...videos, { title: "Nieuwe Video", subtitle: "", thumb: "images/default.jpg", url: "", leafStyle: "leaf-oak" }])} style={{ backgroundColor: "#e0e0e0", color: "#333", padding: "10px 20px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>+ Video Toevoegen</button>
                                    <button onClick={handleSaveVideos} disabled={isSaving} style={{ backgroundColor: "#333", color: "white", padding: "10px 30px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>Opslaan</button>
                                </div>
                            </div>
                        </details>

                        {/* Sectie: Omgeving */}
                        <details className="sectie inrichten" style={{ border: "1px solid #eee", borderRadius: "12px", padding: "14px 18px" }}>
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#333", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>🌲 Omgeving TIPS</summary>
                            <div style={{ marginTop: "15px" }}>

                                {/* AI Prompt */}
                                <details style={{ marginBottom: "15px", backgroundColor: "#f8f7f2", borderRadius: "8px", padding: "12px" }}>
                                    <summary style={{ cursor: "pointer", fontWeight: "bold", fontSize: "0.9rem", color: "#4A5D23" }}>🤖 AI Samenvatting Prompt (klik om aan te passen)</summary>
                                    <textarea value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc", minHeight: "120px", fontFamily: "inherit", fontSize: "0.85rem", marginTop: "10px", lineHeight: "1.5" }} />
                                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "8px" }}>
                                        <label style={{ fontSize: "0.85rem", color: "#555", whiteSpace: "nowrap" }}>Max tekens van website:</label>
                                        <input type="number" value={aiMaxChars} onChange={e => setAiMaxChars(Math.max(500, parseInt(e.target.value) || 4000))} min={500} max={15000} step={500} style={{ width: "100px", padding: "6px 10px", borderRadius: "6px", border: "1px solid #ccc", fontSize: "0.85rem" }} />
                                        <span style={{ fontSize: "0.75rem", color: "#999" }}>Minder = sneller & goedkoper, meer = uitgebreider</span>
                                    </div>
                                    <p style={{ fontSize: "0.75rem", color: "#999", marginTop: "5px" }}>Deze prompt wordt gebruikt wanneer je op "✨ AI Samenvatting" klikt bij een tip. De AI leest de website en maakt een samenvatting op basis van deze instructie.</p>
                                </details>

                                <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={makeDragEnd(omgeving, setOmgeving)}>
                                        <SortableContext items={omgeving.map((_, i) => `item-${i}`)} strategy={verticalListSortingStrategy}>
                                            {omgeving.map((tip, idx) => (
                                                <SortableItem key={`omg-${idx}`} id={`item-${idx}`} titel={tip.name}>
                                                    <button onClick={() => setOmgeving(omgeving.filter((_, i) => i !== idx))} style={{ position: "absolute", top: "10px", right: "10px", backgroundColor: "#d9534f", color: "white", border: "none", borderRadius: "4px", padding: "5px 10px", cursor: "pointer", fontSize: "0.8rem" }}>X Verwijder</button>

                                                    <div style={{ display: "flex", gap: "10px", marginBottom: "10px", marginTop: "5px" }}>
                                                        <div style={{ flex: 2 }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Titel</label>
                                                            <input type="text" value={tip.name} onChange={e => { const n = [...omgeving]; n[idx].name = e.target.value; setOmgeving(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} />
                                                        </div>
                                                        <div style={{ flex: 2 }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Afbeelding</label>
                                                            <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                                                                {tip.image && (
                                                                    <img src={imagePreviewUrls[tip.image] || `/${tip.image}`} alt="Preview" style={{ width: "120px", height: "120px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />
                                                                )}
                                                                <select value={tip.image || ""} onChange={e => { const n = [...omgeving]; n[idx].image = e.target.value; setOmgeving(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }}>
                                                                    <option value="">-- Geen afbeelding --</option>
                                                                    {availableImages.map(img => {
                                                                        const name = img.split('/').pop() || '';
                                                                        const nameWithoutExt = name.replace(/\.[^/.]+$/, "");
                                                                        return <option key={img} value={img}>{nameWithoutExt}</option>;
                                                                    })}
                                                                </select>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div style={{ display: "flex", gap: "10px", marginBottom: "10px" }}>
                                                        <div style={{ flex: 1 }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Website link (optioneel)</label>
                                                            <input type="text" value={tip.url || ""} onChange={e => { const n = [...omgeving]; n[idx].url = e.target.value; setOmgeving(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="https://..." />
                                                        </div>
                                                        <div style={{ flex: 1 }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>📍 Adres (optioneel)</label>
                                                            <input type="text" value={tip.adres || ""} onChange={e => { const n = [...omgeving]; n[idx].adres = e.target.value; setOmgeving(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="Straat 1, Plaatsnaam" />
                                                        </div>
                                                    </div>

                                                    <div style={{ display: "flex", gap: "10px", marginBottom: "10px", flexWrap: "wrap" }}>
                                                        <div style={{ flex: 1, minWidth: "120px" }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>🧭 Afstand (bijv: 1,3)</label>
                                                            <input type="text" value={tip.distance || ""} onChange={e => { const n = [...omgeving]; n[idx].distance = e.target.value; setOmgeving(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="1,3" />
                                                        </div>
                                                        <div style={{ flex: 1, minWidth: "120px" }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>🚶 Lopen (min)</label>
                                                            <input type="text" value={tip.walkTime || ""} onChange={e => { const n = [...omgeving]; n[idx].walkTime = e.target.value; setOmgeving(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="15" />
                                                        </div>
                                                        <div style={{ flex: 1, minWidth: "120px" }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>🚲 Fiets (min)</label>
                                                            <input type="text" value={tip.bikeTime || ""} onChange={e => { const n = [...omgeving]; n[idx].bikeTime = e.target.value; setOmgeving(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="6" />
                                                        </div>
                                                        <div style={{ flex: 1, minWidth: "120px" }}>
                                                            <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>🚗 Auto (min)</label>
                                                            <input type="text" value={tip.carTime || ""} onChange={e => { const n = [...omgeving]; n[idx].carTime = e.target.value; setOmgeving(n); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #ccc" }} placeholder="4" />
                                                        </div>
                                                    </div>

                                                    <label style={{ display: "block", fontSize: "0.85rem", color: "#555", marginBottom: "5px" }}>Bodytekst / Omschrijving</label>
                                                    {tip.url && tip.url.length > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAiSummary(idx)}
                                                            disabled={summarizingIndex !== null}
                                                            style={{
                                                                marginBottom: "8px",
                                                                padding: "6px 14px",
                                                                borderRadius: "6px",
                                                                border: "1px solid #4A5D23",
                                                                backgroundColor: summarizingIndex === idx ? "#4A5D23" : "#f8f7f2",
                                                                color: summarizingIndex === idx ? "white" : "#4A5D23",
                                                                cursor: summarizingIndex !== null ? "wait" : "pointer",
                                                                fontWeight: "bold",
                                                                fontSize: "0.8rem",
                                                            }}
                                                        >
                                                            {summarizingIndex === idx ? "⏳ Bezig met samenvatten..." : "✨ AI Samenvatting"}
                                                        </button>
                                                    )}
                                                    <RichTextEditor content={tip.desc} onChange={html => { const n = [...omgeving]; n[idx].desc = html; setOmgeving(n); }} />
                                                </SortableItem>
                                            ))}
                                        </SortableContext>
                                    </DndContext>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                        <button onClick={() => setOmgeving([...omgeving, { name: "Nieuwe Tip", desc: "", image: "", url: "", adres: "", widgetCode: "", distance: "", walkTime: "", bikeTime: "", carTime: "" }])} style={{ backgroundColor: "#e0e0e0", color: "#333", padding: "10px 20px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>+ Tip Toevoegen</button>
                                        <button onClick={handleSaveOmgeving} disabled={isSaving} style={{ backgroundColor: "#333", color: "white", padding: "10px 30px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>Opslaan</button>
                                    </div>
                                </div>
                            </div>
                        </details>


                        {/* Sectie: Verlopen Boeking Pagina */}
                        <details className="sectie inrichten" style={{ border: "1px solid #eee", borderRadius: "12px", padding: "14px 18px" }}>
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#333", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>⏰ Verlopen Boeking Pagina</summary>
                            <div style={{ marginTop: "15px" }}>
                                <p style={{ fontSize: "0.85rem", color: "#666", marginBottom: "15px" }}>Deze pagina wordt getoond wanneer een gast zijn/haar link opent nadat de vertrekdatum is verstreken. Gebruik de editor om een persoonlijke boodschap samen te stellen.</p>
                                <RichTextEditor content={expiredPageContent} onChange={setExpiredPageContent} images={availableImages} />
                                <button onClick={handleSaveExpiredPage} disabled={isSaving} style={{ marginTop: "10px", alignSelf: "flex-end", backgroundColor: "#333", color: "white", padding: "10px 20px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>Opslaan</button>
                            </div>
                        </details>

                        {/* Sectie: Mediabibliotheek */}
                        <details
                            className="sectie inrichten"
                            style={{ border: "1px solid #eee", borderRadius: "12px", padding: "14px 18px" }}
                            onToggle={(e) => { if (e.target === e.currentTarget && e.currentTarget.open) loadMediaLibrary(); }}
                        >
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#333", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>🖼️ Mediabibliotheek</summary>
                            <div style={{ marginTop: "15px" }}>
                                {isLoadingMedia && <p style={{ fontSize: "0.85rem", color: "#666" }}>⏳ Laden...</p>}
                                {mediaLoaded && (
                                    <>
                                        {mediaGithubOk === false && (
                                            <p style={{ fontSize: "0.85rem", color: "#b3362a", backgroundColor: "#fdecea", padding: "10px", borderRadius: "8px", marginBottom: "15px" }}>
                                                ⚠️ GITHUB_TOKEN ontbreekt — bekijken werkt, uploaden en verwijderen zijn uitgeschakeld.
                                            </p>
                                        )}
                                        <p style={{ fontSize: "0.85rem", color: "#666", marginBottom: "10px" }}>
                                            {mediaImages.length} afbeelding(en) in public/images. Na uploaden/verwijderen duurt het ±1-2 min voordat de wijziging live op de site staat.
                                        </p>

                                        {mediaGithubOk && (
                                            <div style={{ marginBottom: "15px" }}>
                                                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", backgroundColor: "#4A5D23", color: "white", padding: "10px 20px", borderRadius: "6px", cursor: isUploadingMedia ? "wait" : "pointer", fontWeight: "bold", opacity: isUploadingMedia ? 0.75 : 1 }}>
                                                    {isUploadingMedia
                                                        ? <><span style={{ display: "inline-block", animation: "vdcSpin 1.2s linear infinite" }}>⏳</span> Bezig met uploaden...</>
                                                        : <>📤 Afbeeldingen uploaden</>}
                                                    <input
                                                        type="file"
                                                        multiple
                                                        accept="image/*,.heic,.heif"
                                                        disabled={isUploadingMedia}
                                                        onChange={(e) => { handleMediaUpload(e.target.files); e.target.value = ""; }}
                                                        style={{ display: "none" }}
                                                    />
                                                </label>
                                                {uploadStatusLines.length > 0 && (
                                                    <div style={{ marginTop: "10px", fontSize: "0.78rem", color: "#444", backgroundColor: "#f8f7f2", borderRadius: "8px", padding: "10px" }}>
                                                        {uploadStatusLines.map((line, i) => <div key={i}>{line}</div>)}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "12px" }}>
                                            {mediaImages.map(img => {
                                                const usage = mediaUsage[img.name];
                                                const usageKnown = !!usage;
                                                const isUnused = usageKnown && !usage.used;
                                                return (
                                                    <div key={img.name} style={{ position: "relative", border: `2px solid ${isUnused ? "#4A5D23" : "#eee"}`, borderRadius: "8px", padding: "8px", backgroundColor: isUnused ? "#f2f7ef" : "#fff" }}>
                                                        {!img.isLive && (
                                                            <span style={{ position: "absolute", top: "6px", left: "6px", zIndex: 2, backgroundColor: "rgba(0,0,0,0.65)", color: "#fff", fontSize: "0.62rem", padding: "2px 6px", borderRadius: "10px" }}>⏳ wordt gepubliceerd</span>
                                                        )}
                                                        {deletingImage === img.name && (
                                                            <div style={{ position: "absolute", inset: 0, zIndex: 3, backgroundColor: "rgba(255,255,255,0.8)", borderRadius: "8px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "6px" }}>
                                                                <span style={{ fontSize: "1.6rem", animation: "vdcSpin 1.2s linear infinite", display: "inline-block" }}>⏳</span>
                                                                <span style={{ fontSize: "0.7rem", color: "#b3362a", fontWeight: "bold" }}>Verwijderen...</span>
                                                            </div>
                                                        )}
                                                        <img
                                                            src={img.previewUrl}
                                                            alt={img.name}
                                                            loading="lazy"
                                                            onClick={() => setLightbox({ src: img.previewUrl, name: img.name })}
                                                            title="Klik om groot te bekijken"
                                                            style={{ width: "100%", height: "90px", objectFit: "cover", borderRadius: "4px", marginBottom: "6px", backgroundColor: "#eee", cursor: "zoom-in" }}
                                                        />
                                                        <div style={{ fontSize: "0.72rem", wordBreak: "break-all", fontWeight: "bold" }}>{img.name}</div>
                                                        <div style={{ fontSize: "0.68rem", color: "#999" }}>{img.sizeKB} KB</div>
                                                        <div style={{ marginTop: "4px" }}>
                                                            {isUnused ? (
                                                                mediaGithubOk ? (
                                                                    <button
                                                                        onClick={() => handleDeleteMedia(img.name)}
                                                                        disabled={deletingImage === img.name}
                                                                        style={{ width: "100%", backgroundColor: "#d9534f", color: "white", border: "none", borderRadius: "6px", padding: "4px 0", fontSize: "0.7rem", cursor: "pointer", fontWeight: "bold" }}
                                                                    >
                                                                        {deletingImage === img.name ? "⏳" : "🗑️ Verwijderen"}
                                                                    </button>
                                                                ) : (
                                                                    <div style={{ fontSize: "0.7rem", color: "#4A5D23", fontWeight: "bold" }}>🟢 Niet gebruikt</div>
                                                                )
                                                            ) : usageKnown ? (
                                                                <details>
                                                                    <summary style={{ display: "list-item", listStylePosition: "inside", width: "100%", boxSizing: "border-box", backgroundColor: "#eee", color: "#b3362a", border: "none", borderRadius: "6px", padding: "4px 6px", fontSize: "0.7rem", cursor: "pointer", fontWeight: "bold" }}>
                                                                        In gebruik ({usage.locations.length})
                                                                    </summary>
                                                                    <ul style={{ fontSize: "0.65rem", color: "#666", paddingLeft: "16px", margin: "4px 0 0" }}>
                                                                        {usage.locations.map((loc, i) => <li key={i}>{loc}</li>)}
                                                                    </ul>
                                                                </details>
                                                            ) : (
                                                                <div style={{ fontSize: "0.7rem", color: "#999", fontWeight: "bold" }}>⏳ Status laden...</div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </>
                                )}
                            </div>
                        </details>

                        {pendingConflict && (
                            <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(26,26,26,0.45)", backdropFilter: "blur(3px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2000, padding: "20px" }}>
                                <div style={{ background: "#fff", borderRadius: "16px", padding: "28px", maxWidth: "440px", width: "100%", boxShadow: "0 20px 50px rgba(0,0,0,0.25)" }}>
                                    <h3 style={{ margin: 0, fontFamily: "Lora, serif", fontSize: "1.25rem", color: "#4A5D23" }}>Naam bestaat al</h3>
                                    <p style={{ marginTop: "12px", marginBottom: "24px", fontSize: "0.92rem", color: "#555", lineHeight: 1.5 }}>
                                        Er bestaat al een afbeelding met de naam <strong>{pendingConflict.fileName}</strong>. Wat wil je doen?
                                    </p>
                                    <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                                        <button onClick={() => pendingConflict.resolve("cancel")} style={{ backgroundColor: "#f0f0f0", color: "#555", border: "none", borderRadius: "8px", padding: "10px 20px", cursor: "pointer", fontWeight: "bold", fontSize: "0.9rem" }}>Overslaan</button>
                                        <button onClick={() => pendingConflict.resolve("rename")} style={{ backgroundColor: "#4A5D23", color: "white", border: "none", borderRadius: "8px", padding: "10px 20px", cursor: "pointer", fontWeight: "bold", fontSize: "0.9rem" }}>Hernoemen</button>
                                        <button onClick={() => pendingConflict.resolve("overwrite")} style={{ backgroundColor: "#d9534f", color: "white", border: "none", borderRadius: "8px", padding: "10px 20px", cursor: "pointer", fontWeight: "bold", fontSize: "0.9rem" }}>Overschrijven</button>
                                    </div>
                                </div>
                            </div>
                        )}

                        <ConfirmDialog
                            open={!!blockedDelete}
                            title={blockedDelete ? `"${blockedDelete.name}" is nog in gebruik` : ""}
                            message="Deze afbeelding kan niet verwijderd worden zolang hij nog gebruikt wordt op:"
                            details={blockedDelete?.locations}
                            variant="danger"
                            onCancel={() => setBlockedDelete(null)}
                        />

                        <ConfirmDialog
                            open={!!confirmDelete}
                            title="Afbeelding verwijderen?"
                            message={confirmDelete ? `"${confirmDelete}" wordt definitief verwijderd. Dit is niet ongedaan te maken vanuit dit scherm.` : ""}
                            confirmLabel="Ja, verwijderen"
                            variant="danger"
                            onConfirm={() => confirmDelete && doDeleteMedia(confirmDelete)}
                            onCancel={() => setConfirmDelete(null)}
                        />


                        <details className="sectie inrichten" style={{ border: "1px solid #eee", borderRadius: "12px", padding: "14px 18px" }}>
                            <summary className="sectie-kop" style={{ fontSize: "1.15rem", color: "#333", cursor: "pointer", fontWeight: "bold", listStylePosition: "inside", outline: "none" }}>🤖 Chatbot Kennisbank</summary>
                            <div style={{ marginTop: "15px" }}>
                                <p style={{ fontSize: "0.85rem", color: "#666", marginBottom: "15px" }}>Alles wat je hier invoert wordt als extra context meegegeven aan de Digitale Conciërge. Hoe meer detail, hoe beter de chatbot kan antwoorden.</p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                    <textarea
                                        value={chatbotContext}
                                        onChange={e => setChatbotContext(e.target.value)}
                                        style={{ width: "100%", padding: "12px", borderRadius: "6px", border: "1px solid #ccc", minHeight: "200px", fontFamily: "inherit", fontSize: "0.95rem", lineHeight: "1.5" }}
                                        placeholder="Bijv: De sauna mag alleen aan tussen 16:00 en 22:00. De sleutel van het schuurtje zit onder de bloempot. Dekens en kussens liggen in de gang-kast..."
                                    />
                                    <button onClick={handleSaveChatbotContext} disabled={isSaving} style={{ alignSelf: "flex-end", backgroundColor: "#333", color: "white", padding: "10px 20px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "bold" }}>Opslaan</button>
                                </div>
                            </div>
                        </details>

                        <div className="groepskop" style={{ marginTop: "14px" }}>Landingspagina</div>
                        <LandingspaginaHeader toonMelding={toonMelding} />
                        <LandingspaginaPromo toonMelding={toonMelding} />

                    </div>
                </div>
            </div>

            {voyandoPopup && voyando?.actief && (
                <div onClick={() => setVoyandoPopup(false)} style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.35)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
                    <div role="dialog" aria-label="Historie uit Voyando" onClick={e => e.stopPropagation()} style={{ backgroundColor: "white", borderRadius: "12px", padding: "20px 22px", width: "100%", maxWidth: "520px", maxHeight: "80vh", overflowY: "auto", boxShadow: "0 12px 40px rgba(0,0,0,0.2)", fontSize: "0.9rem", color: "#444" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                            <strong style={{ fontSize: "1.05rem", color: "#333" }}>🕘 Historie uit Voyando</strong>
                            <button onClick={() => setVoyandoPopup(false)} aria-label="Sluiten" style={{ background: "none", border: "none", fontSize: "1.3rem", cursor: "pointer", color: "#888", lineHeight: 1 }}>×</button>
                        </div>
                        {voyando.stand.gelukt === false && <div style={{ marginTop: "10px", color: "#a3352a", backgroundColor: "#fff4f2", border: "1px solid #e5b4ac", borderRadius: "6px", padding: "8px 10px" }}>Ophalen mislukt: {voyando.stand.fout}</div>}
                        {(() => {
                            const historie = voyando.stand.historie ?? (voyando.stand.laatsteWijzigingen ? voyando.stand.laatsteWijzigingen.regels.map(r => ({ ...r, op: voyando.stand.laatsteWijzigingen!.op })) : []);
                            if (!historie.length) return <div style={{ marginTop: "12px", color: "#888" }}>Nog geen wijzigingen sinds de koppeling.</div>;
                            return (
                                <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
                                    {historie.map((r, i) => (
                                        <li key={i} style={{ padding: "7px 0", borderBottom: "1px solid #f0f0f0" }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
                                                <span>
                                                    <span style={{ ...labelKnop, cursor: "default", marginRight: "8px", backgroundColor: r.soort === "geannuleerd" ? "#fde8e6" : r.soort === "nieuw" ? "#dcfce7" : "#fef3c7", color: r.soort === "geannuleerd" ? "#a3352a" : r.soort === "nieuw" ? "#166534" : "#92400e" }}>{r.soort}</span>
                                                    <strong>{r.naam || r.id}</strong> <span style={{ color: "#999" }}>({r.id})</span>
                                                </span>
                                                <span style={{ color: "#999", fontSize: "0.78rem", whiteSpace: "nowrap" }}>{new Date(r.op).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                                            </div>
                                            <div style={{ color: "#666", fontSize: "0.82rem", marginTop: "2px" }}>{r.tekst}</div>
                                        </li>
                                    ))}
                                </ul>
                            );
                        })()}
                        <div style={{ marginTop: "14px", color: "#888", fontSize: "0.8rem", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                            <span>{voyando.stand.laatst ? `Laatst opgehaald ${new Date(voyando.stand.laatst).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${voyando.stand.aantal ?? 0} boekingen in Voyando` : "Nog niet opgehaald"}</span>
                            <button onClick={() => haalVoyando(true)} disabled={voyandoBezig} title="Niet nodig: ophalen gaat vanzelf. Handig als je net iets in Voyando hebt gewijzigd en niet wilt wachten." style={{ background: "none", border: "none", padding: 0, color: "#4A5D23", textDecoration: "underline", cursor: voyandoBezig ? "default" : "pointer", fontSize: "0.8rem", opacity: voyandoBezig ? 0.6 : 1 }}>{voyandoBezig ? "Bezig…" : "Nu ophalen"}</button>
                        </div>
                        <div style={{ marginTop: "8px", color: "#999", fontSize: "0.78rem" }}>Nieuwe boekingen, andere datums en annuleringen komen vanzelf binnen. Het nummer en de datums wijzig je in Voyando.</div>
                    </div>
                </div>
            )}

            {/* Zwevende Alle Wijzigingen Opslaan Knop: alleen bij niet-opgeslagen wijzigingen in de inrichting. Boekingen en schoonmaak slaan zelf op. */}
            {nietOpgeslagen && <button
                onClick={handleSaveAll}
                disabled={isSaving}
                className="hover:scale-105 transition-transform"
                style={{
                    position: "fixed",
                    bottom: "40px",
                    right: "30px",
                    backgroundColor: "#4A5D23",
                    color: "white",
                    padding: "16px 28px",
                    borderRadius: "50px",
                    border: "3px solid rgba(255,255,255,0.2)",
                    cursor: isSaving ? "wait" : "pointer",
                    fontWeight: "bold",
                    fontSize: "1.1rem",
                    boxShadow: "0 10px 25px rgba(74, 93, 35, 0.5)",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    zIndex: 9998,
                    opacity: isSaving ? 0.7 : 1
                }}
            >
                {/* @ts-ignore */}
                <ion-icon name="save-outline" style={{ fontSize: "1.4rem" }}></ion-icon>
                Alles Opslaan
            </button>}

            <style>{`@keyframes vdcSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

            <ImageLightbox
                src={lightbox?.src || null}
                name={lightbox?.name}
                onClose={() => setLightbox(null)}
            />

            <ConfirmDialog
                open={!!dialog}
                title={dialog?.title || ""}
                message={dialog?.message}
                details={dialog?.details}
                confirmLabel={dialog?.confirmLabel}
                variant={dialog?.variant}
                onConfirm={dialog?.onConfirm}
                onCancel={() => setDialog(null)}
            />
        </div>
    );
}
