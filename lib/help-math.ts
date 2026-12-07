type Token = { kind: "number"; value: number } | { kind: "operator"; value: string };

function parse(tokens: Token[]) {
  let index = 0;

  function symbol() { return tokens[index]?.kind === "operator" ? tokens[index].value : null; }

  function atom(): number {
    const token = tokens[index++];
    let value: number;
    if (token?.kind === "number") value = token.value;
    else if (token?.value === "(") {
      value = sum();
      if (symbol() !== ")") throw new Error("Close the parentheses to finish the calculation.");
      index++;
    } else throw new Error("Add a number where the expression is incomplete.");
    if (symbol() === "%") {
      index++;
      value /= 100;
    }
    return value;
  }

  function signed(): number {
    const op = symbol();
    if (op === "+" || op === "-") {
      index++;
      return (op === "-" ? -1 : 1) * signed();
    }
    const value = atom();
    if (symbol() !== "^") return value;
    index++;
    return Math.pow(value, signed());
  }

  function product(): number {
    let value = signed();
    for (let op = symbol(); op === "*" || op === "/"; op = symbol()) {
      index++;
      const next = signed();
      if (op === "/" && next === 0) throw new Error("Division by zero is undefined.");
      value = op === "*" ? value * next : value / next;
    }
    return value;
  }

  function sum(): number {
    let value = product();
    for (let op = symbol(); op === "+" || op === "-"; op = symbol()) {
      index++;
      const next = product();
      value = op === "+" ? value + next : value - next;
    }
    return value;
  }

  const result = sum();
  if (index !== tokens.length) throw new Error("Add an operator between the numbers.");
  if (!Number.isFinite(result)) throw new Error("This calculation doesn’t have a finite real-number result.");
  return result;
}

function numberLabel(value: number) {
  const magnitude = Math.abs(value);
  if (magnitude && (magnitude < 1e-8 || magnitude >= 1e15)) return value.toExponential(10).replace(/\.?0+e/, "e");
  return new Intl.NumberFormat("en", { maximumSignificantDigits: 14 }).format(value);
}

export function calculateHelp(question: string): string | undefined {
  const value = question.trim().toLowerCase().replace(/[?=]+$/, "").trim()
    .replace(/^(?:please\s+)?(?:what(?:'s| is)|calculate|compute|evaluate|solve|work out)\s+/, "")
    .replace(/\b(?:multiplied by|times)\b/g, "*").replace(/\bdivided by\b/g, "/")
    .replace(/\bplus\b/g, "+").replace(/\bminus\b/g, "-")
    .replace(/\bpercent\b/g, "%").replace(/%\s+of\b/g, "% *")
    .replace(/[×✕]/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-")
    .replace(/(\d)\s*x\s*(?=\d)/g, "$1 * ").replace(/\*\*/g, "^")
    .replace(/(\d),(?=\d{2,3}\b)/g, "$1");
  const currency = (value.match(/[₹$€£]/g) ?? []);
  let expression = value.replace(/[₹$€£]\s*(?=[.\d])/g, "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(expression)) return;
  const adjustment = expression.match(/^(\d+(?:\.\d+)?)\s*%\s*(discount|markup|tax|gst)\s+(?:on|of)\s+(\d+(?:\.\d+)?)$/);
  if (adjustment) {
    const [, rate, operation, amount] = adjustment;
    expression = amount + " * (1 " + (operation === "discount" ? "-" : "+") + " " + rate + "%)";
  }
  if (expression.length > 200 || !/^[\d.()+*/^%\s-]+$/.test(expression)
    || !/\d/.test(expression) || !/[+*/^%()\-]/.test(expression)) return;
  if (new Set(currency).size > 1) return "Use one currency for this calculation.";
  const parts = expression.match(/\d+(?:\.\d*)?|\.\d+|[^\s]/g) ?? [];
  try {
    const tokens: Token[] = parts.map(part => /^\.?\d/.test(part)
      ? {kind: "number", value: Number(part)}
      : {kind: "operator", value: part});
    const answer = numberLabel(parse(tokens));
    return (adjustment ? "Adjusted total: " : "") + (currency[0] ?? "") + answer + "\n" + expression.trim() + " = " + answer;
  } catch (error) {
    return error instanceof Error ? error.message : "I couldn’t evaluate that calculation.";
  }
}
