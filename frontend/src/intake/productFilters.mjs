export function filterProducts(products, filters, query, archived) {
  const term=query.trim().toLowerCase();
  return products.filter(p=>(p.status==="archived")===archived &&
    (!term||[p.title,p.category,p.productCode,p.sku,p._id,p.fabric?.top,p.fabric?.bottom,p.fabric?.dupatta,p.brand,...(p.colours||[]),...((p.balances||[]).map(b=>b.sku))].join(" ").toLowerCase().includes(term)) &&
    (!filters.collection||p.collections?.includes(filters.collection)) &&
    (!filters.category||p.category===filters.category) &&
    (!filters.status||(p.status||"published")===filters.status) &&
    (!filters.availability||(filters.availability==="in-stock"?Number(p.stock)>0:Number(p.stock)<=0)) &&
    (!filters.channel||(filters.channel==="both"?p.salesChannels?.online!==false&&p.salesChannels?.showroom!==false:filters.channel==="online"?p.salesChannels?.online!==false:p.salesChannels?.showroom!==false))
  );
}
