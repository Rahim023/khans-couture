// Also catch old guest carts saved before conversion.
export function hasDemo(items) {
  return items.some((item) => {
    const id = String(item.productId || item.id || item._id || "");
    return (
      /^prod-khans-0(?:0[1-9]|[1-5][0-9]|6[0-7])$/.test(id) ||
      [
        "5f475d2e-3cb9-42aa-9ca0-5e73bdc6c2cd",
        "1072cbef-0472-4532-b91e-03298c05863e",
      ].includes(id)
    );
  });
}
