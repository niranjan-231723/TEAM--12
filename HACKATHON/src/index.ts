import { getSnapshot } from "./snapshot.js";
import { compare } from "./comparison.js";

const PAGE = "leetcode.com";

const params = new URLSearchParams({
  url: PAGE,
  output: "json",
  fl: "timestamp",
  filter: "statuscode:200",
  collapse: "digest",
});

const res = await fetch("https://web.archive.org/cdx/search/cdx?" + params);
const data = await res.json();

const timestamps: string[] = data.slice(1).map((row: string[]) => row[0]);
console.log(timestamps.length, "versions, oldest", timestamps[0], "newest", timestamps[timestamps.length - 1]);

const test = timestamps.slice(-4);   // 4 newest = 3 pairs, for testing

for (let i = 0; i < test.length - 1; i++) {
  const oldTs = test[i];
  const newTs = test[i + 1];

  if(!oldTs || !newTs){
    continue;
  }
  const oldHtml = await getSnapshot(PAGE, oldTs);
  const newHtml = await getSnapshot(PAGE, newTs);
  
  if (!oldHtml || !newHtml) continue;

  const differences = compare(oldHtml, newHtml);
  console.log(oldTs, "vs", newTs, "->", differences.length, "changes");

 for (const d of differences) {
  console.log(`[${d.changeType}] ${d.heading}`);
  console.log("  OLD:", d.oldText);
  console.log("  NEW:", d.newText);
  console.log("");
} 

}