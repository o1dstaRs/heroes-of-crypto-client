const pluralRu = (value: string, one: string, few: string, many: string): string => {
    if (/[.,]/.test(value)) return few; // 2,5 круга
    const count = Math.abs(Number(value));
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many;
};

/**
 * A translation agrees a noun with the number before it through `{one|few|many}`: "{} {круг|круга|кругов}" reads
 * "1 круг", "3 круга", "5 кругов". Languages without plural forms never write the group.
 */
export const applyPlurals = (text: string): string =>
    text.replace(
        /([0-9]+(?:[.,][0-9]+)?)(\s*)\{([^|{}]*)\|([^|{}]*)\|([^|{}]*)\}/g,
        (_, value, space, one, few, many) => `${value}${space}${pluralRu(value, one, few, many)}`,
    );

/**
 * Russian writes a decimal comma: "на 0,7", "1,5 шага", "+2,1". Changes only a value that is a number ("0.7", "+2.1",
 * "33.75%"); names, versions and other text pass through.
 */
export const russianDecimal = (value: string): string => value.replace(/^([+-]?[0-9]+)\.([0-9]+%?)$/, "$1,$2");
