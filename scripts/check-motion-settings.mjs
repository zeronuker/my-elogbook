// Old saves must keep their look when Page transitions start from the animation settings.
import assert from "node:assert";
import { pageSeed } from "../src/logbookConstants.js";

const load = (saved) => ({ ...pageSeed(saved), ...saved });
const pages = ({ pageEnabled, pageStyle, pageSpeed }) => [pageEnabled, pageStyle, pageSpeed];

assert.deepStrictEqual(pages(load({})), [true, "slide", "normal"]);
assert.deepStrictEqual(pages(load({ animEnabled: false, animStyle: "rise", animSpeed: "slow" })), [false, "rise", "slow"]);
assert.deepStrictEqual(pages(load({ animStyle: "stagger", animSpeed: "slower" })), [true, "rise", "slower"]);
assert.strictEqual(load({ animStyle: "stagger" }).animStyle, "stagger"); // Animations keeps Cascade
assert.deepStrictEqual(pages(load({ animEnabled: false, pageEnabled: true, pageStyle: "fade", pageSpeed: "normal" })), [true, "fade", "normal"]);
console.log("motion settings: ok");
