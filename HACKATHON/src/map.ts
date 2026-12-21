
import * as cheerio from "cheerio";

export function extractSections(html: string): Map<string, string> {
    const $ = cheerio.load(html);

    $("script, style, noscript, template, svg").remove();

    const sections = new Map<string, string>();
    let current = "Top of page";

    $("body *").each((_, el) => {
        const tag = String($(el).prop("tagName") ?? "").toLowerCase();

        const text = $(el)
            .contents()
            .filter((_, node) => node.type === "text")
            .map((_, node) => $(node).text())
            .get()
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();

        if (!text) return;

        if (/^h[1-6]$/.test(tag)) {
            current = text;

            if (!sections.has(current)) {
                sections.set(current, "");
            }
        } else {
            const before = sections.get(current) ?? "";
            sections.set(current, (before + " " + text).trim());
        }
    });

    return sections;
}
