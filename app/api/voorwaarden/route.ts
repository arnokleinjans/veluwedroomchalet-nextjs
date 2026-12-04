import { NextResponse } from 'next/server';

const ACCOMMODATIE = 7188;
const TOEGESTAAN = new Set(["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "h1", "h2", "h3", "h4"]);

function schoon(html: string): string {
    return html
        .replace(/<(script|style|iframe|object)[\s\S]*?<\/\1>/gi, "")
        .replace(/<\/?([a-z0-9]+)\b[^>]*>/gi, (tag, naam: string) => {
            const n = naam.toLowerCase();
            if (!TOEGESTAAN.has(n)) return "";
            if (n === "br") return "<br>";
            return tag.startsWith("</") ? `</${n}>` : `<${n}>`;
        });
}

async function haal(soort: "rules" | "conditions", sleutel: string): Promise<Record<string, string> | null> {
    const res = await fetch(`https://voyando.com/api/v1/accommodations/${ACCOMMODATIE}/${soort}/`, {
        headers: { Authorization: `Bearer ${sleutel}`, Accept: "application/json", "User-Agent": "veluwedroomchalet-beheer/1.0" },
        next: { revalidate: 86400 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return (soort === "rules" ? data.description : data.conditions) || null;
}

export async function GET(req: Request) {
    const url = new URL(req.url);
    const soort = url.searchParams.get("soort") === "conditions" ? "conditions" : "rules";
    const taal = url.searchParams.get("taal") || "nl";
    const sleutel = process.env.VOYANDO_API_KEY;
    if (!sleutel) return NextResponse.json({ error: "niet beschikbaar" }, { status: 503 });

    try {
        const teksten = await haal(soort, sleutel);
        const tekst = teksten?.[taal] || teksten?.nl;
        if (!tekst) return NextResponse.json({ error: "niet gevonden" }, { status: 404 });
        return NextResponse.json({ html: schoon(tekst) }, { headers: { "Cache-Control": "public, max-age=3600" } });
    } catch {
        return NextResponse.json({ error: "ophalen mislukt" }, { status: 502 });
    }
}
