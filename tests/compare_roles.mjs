// Use the same weights and rounding as the map. Only the two report routes are needed.
import { readFileSync } from "node:fs";
import { fit } from "../web/sofia/role-fit.js";

const profile = JSON.parse(readFileSync(0, "utf8"));
const scores = profile.career.routes.slice(0, 2).map(({ role }, index) => {
  const key = "r" + index;
  const facts = profile.facts.filter(
    (f) => f.category !== "Самочувствие" && !f.explore_key && (f.route ?? f.career_index) === index,
  );
  return fit(profile, { role, key }, facts).score;
});
console.log(JSON.stringify(scores));
