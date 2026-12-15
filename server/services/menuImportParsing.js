const CATEGORY_ALIASES = new Map([
  ["starter", "starter"],
  ["starters", "starter"],
  ["appetizer", "starter"],
  ["appetizers", "starter"],
  ["appetiser", "starter"],
  ["appetisers", "starter"],
  ["snack", "starter"],
  ["snacks", "starter"],
  ["beverage", "drink"],
  ["beverages", "drink"],
  ["drinks", "drink"],
  ["desserts", "dessert"],
  ["entree", "main course"],
  ["entrees", "main course"],
  ["mains", "main course"],
  ["main courses", "main course"],
]);

export function normalizeMenuText(value = "") {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function canonicalCategory(value) {
  const normalized = normalizeMenuText(value);
  return CATEGORY_ALIASES.get(normalized) || normalized;
}

function levenshteinSimilarity(left, right) {
  if (left === right) return 1;
  if (!left || !right) return 0;
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    let diagonal = previous[0];
    previous[0] = row;
    for (let column = 1; column <= right.length; column += 1) {
      const old = previous[column];
      previous[column] = Math.min(
        previous[column] + 1,
        previous[column - 1] + 1,
        diagonal + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
      diagonal = old;
    }
  }
  return 1 - previous[right.length] / Math.max(left.length, right.length);
}

export function suggestMenuCategory(sectionName, categories = []) {
  const sourceNames = [
    normalizeMenuText(sectionName),
    canonicalCategory(sectionName),
  ].filter(Boolean);
  if (!sourceNames.length) return null;

  let best = null;
  for (const category of categories) {
    const rawNames = [category.name, category.globalName || ""]
      .map(normalizeMenuText)
      .filter(Boolean);
    const matchNames = [
      ...rawNames,
      ...rawNames.map(canonicalCategory),
    ].filter(Boolean);
    if (!matchNames.length) continue;
    const confidence = Math.max(
      ...sourceNames.flatMap((source) =>
        matchNames.map((matchName) => {
          if (source === matchName) return 1;
          const similarity = levenshteinSimilarity(source, matchName);
          const sourceTokens = new Set(source.split(" "));
          const candidateTokens = new Set(matchName.split(" "));
          const shared = [...sourceTokens].filter((token) =>
            candidateTokens.has(token),
          ).length;
          const tokenOverlap =
            shared / Math.max(sourceTokens.size, candidateTokens.size);
          return Math.max(similarity, tokenOverlap * 0.88);
        }),
      ),
    );
    if (!best || confidence > best.confidence) {
      best = { id: String(category.id), kind: category.kind, name: category.name, confidence };
    }
  }
  return best && best.confidence >= 0.72 ? best : null;
}

function parseAmount(value) {
  const amount = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function extractPreparationTime(line) {
  const match =
    /(?:prep(?:aration)?\s*time|making\s*time|ready\s*in)\s*[:\-]?\s*(\d{1,4})\s*(?:min(?:ute)?s?)/i.exec(
      line,
    );
  if (!match) return { value: null, text: "" };
  const value = Number(match[1]);
  return value >= 1 && value <= 1440
    ? { value, text: match[0] }
    : { value: null, text: "" };
}

function extractPrice(line) {
  const variantPattern =
    /\b(small|regular|medium|large|half|full|mini|family)\s*[:\-]?\s*(?:₹|INR|Rs\.?)?\s*([\d][\d,]*(?:\.\d{1,2})?)/gi;
  const variants = [...line.matchAll(variantPattern)].map((match) => ({
    name: match[1],
    price: parseAmount(match[2]),
  }));
  if (variants.length >= 2 && variants.every((variant) => variant.price !== null)) {
    const name = line.replace(variantPattern, " ").replace(/\s+/g, " ").trim();
    return {
      price: variants[0].price,
      variants,
      nameEnd: Math.min(
        ...[...line.matchAll(variantPattern)].map((match) => match.index),
      ),
      ambiguous: false,
      name,
    };
  }

  const currencyMatch = /(?:₹|INR|Rs\.?)\s*([\d][\d,]*(?:\.\d{1,2})?)/i.exec(
    line,
  );
  if (currencyMatch) {
    const price = parseAmount(currencyMatch[1]);
    return {
      price,
      variants: [],
      nameEnd: currencyMatch.index,
      ambiguous: false,
      name: line.slice(0, currencyMatch.index),
    };
  }

  const trailingAmount =
    /(?:^|[\s.])([\d][\d,]*(?:\.\d{1,2})?)\s*(?:\/-)?$/.exec(line);
  if (!trailingAmount) {
    return { price: null, variants: [], nameEnd: line.length, ambiguous: false, name: line };
  }
  const price = parseAmount(trailingAmount[1]);
  return {
    price,
    variants: [],
    nameEnd: trailingAmount.index + trailingAmount[0].indexOf(trailingAmount[1]),
    ambiguous: false,
    name: line.slice(0, trailingAmount.index + trailingAmount[0].indexOf(trailingAmount[1])),
  };
}

function detectVegetarianMarker(value) {
  if (/\bnon[\s-]?veg(?:etarian)?\b|🔴/.test(value.toLowerCase())) return false;
  if (/\bveg(?:etarian)?\b|🟢/.test(value.toLowerCase())) return true;
  return null;
}

function cleanItemName(value) {
  return value
    .replace(/[•●▪◆]/g, " ")
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(/[\s.·–—-]+$/g, "")
    .replace(/^[\s.·–—-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function isDescriptionLine(line) {
  return (
    line.length >= 24 &&
    line.split(/\s+/).length >= 5 &&
    /[.!?,;]$/.test(line)
  );
}

function isHeading(line, categories, nextLine) {
  if (line.length > 80 || /[₹]|(?:\d[\d,]*)\s*$/.test(line)) return false;
  if (/:$/.test(line)) return true;
  if ((suggestMenuCategory(line, categories)?.confidence || 0) >= 0.9) {
    return true;
  }
  return (
    /^[A-Z\d\s&/()-]{2,60}$/.test(line) &&
    /[A-Z]/.test(line) &&
    Boolean(nextLine && extractPrice(nextLine).price !== null)
  );
}

function itemConfidence(source, explicitCurrency, ocrConfidence) {
  if (source === "text") return explicitCurrency ? 0.94 : 0.78;
  const base = explicitCurrency ? 0.72 : 0.58;
  return Math.round(base * (0.4 + 0.6 * (ocrConfidence || 0)) * 100) / 100;
}

function extractFoodMarker(name) {
  const isVeg = detectVegetarianMarker(name);
  const cleaned = cleanItemName(
    name
      .replace(/\bnon[\s-]?veg(?:etarian)?\b/gi, " ")
      .replace(/\bveg(?:etarian)?\b/gi, " ")
      .replace(/[🟢🔴]/g, " "),
  );
  return { name: cleaned, isVeg };
}

export function parseMenuPages(pages, categories = [], onSkipped = () => {}) {
  const items = [];
  for (const page of pages) {
    let sectionName = "";
    let previousItem = null;
    const lines = String(page.text || "")
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);

    for (const [lineIndex, line] of lines.entries()) {
      const labeledName = /^(?:item\s*)?name\s*:\s*(.+)$/i.exec(line);
      if (labeledName) {
        const marker = extractFoodMarker(labeledName[1]);
        if (marker.name.length < 2) {
          onSkipped({ pageNumber: page.pageNumber, line });
          previousItem = null;
          continue;
        }
        const confidence = itemConfidence(page.source, false, page.confidence);
        const categorySuggestion = suggestMenuCategory(sectionName, categories);
        previousItem = {
          name: marker.name,
          description: "",
          price: null,
          categoryText: sectionName,
          categoryId: categorySuggestion?.id || null,
          categoryKind: categorySuggestion?.kind || null,
          categoryConfidence: categorySuggestion?.confidence || 0,
          confidence,
          reviewStatus: "missing_price",
          preparationTime: null,
          isVeg: marker.isVeg,
          variants: [],
          addOns: [],
          pageNumber: page.pageNumber,
          documentIndex: page.documentIndex || 0,
          approved: false,
          imported: false,
        };
        if (items.length >= 500) {
          throw new Error("Menu extraction is limited to 500 item candidates per upload.");
        }
        items.push(previousItem);
        continue;
      }

      const labeledDescription = /^(?:description|details)\s*:\s*(.*)$/i.exec(line);
      if (labeledDescription) {
        if (previousItem) {
          previousItem.description = [
            previousItem.description,
            labeledDescription[1].trim(),
          ]
            .filter(Boolean)
            .join(" ")
            .slice(0, 500);
        } else {
          onSkipped({ pageNumber: page.pageNumber, line });
        }
        continue;
      }

      const labeledPrice = /^price\s*:\s*(.+)$/i.exec(line);
      if (labeledPrice) {
        if (previousItem) {
          const amount = /(?:₹|INR|Rs\.?)?\s*([\d][\d,]*(?:\.\d{1,2})?)/i.exec(
            labeledPrice[1],
          );
          const price = amount ? parseAmount(amount[1]) : null;
          if (price !== null) {
            previousItem.price = price;
            previousItem.reviewStatus =
              previousItem.confidence < 0.7 ? "low_confidence" : "needs_review";
          } else {
            onSkipped({ pageNumber: page.pageNumber, line });
          }
        } else {
          onSkipped({ pageNumber: page.pageNumber, line });
        }
        continue;
      }

      if (isHeading(line, categories, lines[lineIndex + 1])) {
        sectionName = line.replace(/:$/, "").trim();
        previousItem = null;
        continue;
      }

      const preparation = extractPreparationTime(line);
      if (
        preparation.value !== null &&
        previousItem &&
        /^(?:prep(?:aration)?\s*time|making\s*time|ready\s*in)\b/i.test(line)
      ) {
        previousItem.preparationTime = preparation.value;
        continue;
      }
      const itemLine = preparation.text
        ? line.replace(preparation.text, "").trim()
        : line;
      const extracted = extractPrice(itemLine);
      if (extracted.price === null && previousItem && isDescriptionLine(line)) {
        previousItem.description = [previousItem.description, line]
          .filter(Boolean)
          .join(" ")
          .slice(0, 500);
        continue;
      }

      if (
        extracted.price !== null &&
        previousItem &&
        /^(?:extra|add[\s-]?on|additional)\b/i.test(line)
      ) {
        const addOnName = cleanItemName(extracted.name);
        if (addOnName) {
          previousItem.addOns.push({ name: addOnName, price: extracted.price });
        }
        continue;
      }

      let rawName = extracted.name;
      let description = "";
      const nameAndDescription = rawName.split(/\s+[|]\s+/);
      if (nameAndDescription.length > 1) {
        rawName = nameAndDescription.shift();
        description = nameAndDescription
          .join(" | ")
          .replace(/^description\s*:\s*/i, "")
          .replace(/\s*\|\s*price\s*:\s*$/i, "")
          .slice(0, 500);
      }
      rawName = rawName.replace(/^(?:item\s*)?name\s*:\s*/i, "");
      const marker = extractFoodMarker(rawName);
      const name = marker.name;
      if (name.length < 2) {
        onSkipped({ pageNumber: page.pageNumber, line });
        previousItem = null;
        continue;
      }

      const explicitCurrency = /₹|INR|Rs\.?/i.test(line);
      const confidence = itemConfidence(
        page.source,
        explicitCurrency,
        page.confidence,
      );
      const categorySuggestion = suggestMenuCategory(sectionName, categories);
      const reviewStatus =
        extracted.price === null
          ? "missing_price"
          : confidence < 0.7
            ? "low_confidence"
            : "needs_review";
      const item = {
        name,
        description,
        price: extracted.price,
        categoryText: sectionName,
        categoryId: categorySuggestion?.id || null,
        categoryKind: categorySuggestion?.kind || null,
        categoryConfidence: categorySuggestion?.confidence || 0,
        confidence,
        reviewStatus,
        preparationTime: preparation.value,
        isVeg: marker.isVeg,
        variants: extracted.variants,
        addOns: [],
        pageNumber: page.pageNumber,
        documentIndex: page.documentIndex || 0,
        approved: false,
        imported: false,
      };
      if (items.length >= 500) {
        throw new Error("Menu extraction is limited to 500 item candidates per upload.");
      }
      items.push(item);
      previousItem = item;
    }
  }

  const seen = new Set();
  for (const item of items) {
    if (item.price === null) continue;
    const key = `${normalizeMenuText(item.name)}:${item.price.toFixed(2)}`;
    if (seen.has(key)) {
      item.reviewStatus = "possible_duplicate";
      item.approved = false;
    }
    seen.add(key);
  }
  return items;
}
