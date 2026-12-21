import { extractSections } from "./map.js";

export function compare(oldHtml: string, newHtml: string) {

    const oldSec = extractSections(oldHtml);
    const newSec = extractSections(newHtml);

    const differences: {
        heading: string;
        changeType: "added" | "removed" | "modified";
        oldText: string;
        newText: string;
        severity: "red" | "yellow" | "green";
    }[] = [];

    // Check headings in the new page
    for (const [heading, newText] of newSec) {

        if (!oldSec.has(heading)) {

            // Heading is not present in old page
            differences.push({
                heading,
                changeType: "added",
                oldText: "",
                newText,
                severity: "green"
            });

        } else if (oldSec.get(heading) !== newText) {

            // Heading exists in both pages, but content changed
            differences.push({
                heading,
                changeType: "modified",
                oldText: oldSec.get(heading)!,
                newText,
                severity: "yellow"
            });
        }
    }

    // Check headings removed from the new page
    for (const [heading, oldText] of oldSec) {

        if (!newSec.has(heading)) {

            differences.push({
                heading,
                changeType: "removed",
                oldText,
                newText: "",
                severity: "red"
            });
        }
    }

    return differences;
}