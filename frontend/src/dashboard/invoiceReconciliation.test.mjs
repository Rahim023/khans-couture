import test from "node:test";
import assert from "node:assert/strict";
import { performanceFor } from "./channels.mjs";
import { series } from "./salesSeries.mjs";
import { invoiceTotals, selectedInvoices } from "../studio/invoiceMetrics.mjs";
import { enquiryState, orderKind } from "../studio/metrics.mjs";

const row=(number,source,kind,total,paid,extra={})=>({number,source,kind,total:total*100,paid:paid*100,due:(total-paid)*100,status:"confirmed",day:"2027-01-02",time:"11:00:00",...extra});
const invoices=[
  row("POS","showroom","POS",50000,50000),
  row("CUSTOM","showroom","Custom",20000,9000),
  row("WEB","website","On demand",3000,3000),
  row("WEB-CUSTOM","website","Custom",500,500),
  row("VOID","website","Custom",1000,0,{status:"Cancelled"}),
  row("OLDER","showroom","Custom",400,0,{day:"2026-11-04"}),
];
const report={invoices,start:"2027-01-01",end:"2027-01-02",today:"2027-01-02",
  totals:{sales:7350000,paid:6250000,due:1100000,profit:2150100,value:0},
  merchandiseTotals:{sales:5000000,profit:2150100,todaySales:5000000,todayPaid:5000000},
  lines:[{net:5000000}],receipts:[],balances:[],
  website:{sales:[{amount:300000,profit:null}],receipts:[],balances:[]},
};
test("Dashboard, filtered register and sales graph reconcile to the exact issued invoice totals",()=>{
  for(const [channel,expected] of [["Both",[7350000,6250000,1100000]],["Showroom",[7000000,5900000,1100000]],["Website",[350000,350000,0]]]){
    const p=performanceFor(report,channel), r=invoiceTotals(selectedInvoices(report,channel));
    assert.deepEqual([p.sales,p.paid,p.due],expected);
    assert.deepEqual([r.billed,r.received,r.outstanding],expected);
    assert.equal(p.sales,p.paid+p.due);
    assert.equal(series(report,channel).reduce((s,x)=>s+x.Showroom+x.Website,0),p.sales);
  }
  assert.equal(performanceFor(report,"Both").allDueRows.reduce((n,r)=>n+r.due,0),1140000);
});
test("Enquiry lifecycle and unified order types are not conflated with production stage",()=>{
  assert.equal(enquiryState({status:"Consulting",web:{status:"Pending"}}),"Pending");
  assert.equal(enquiryState({status:"Payment received",web:{status:"Pending",paymentRecorded:true}}),"Pending");
  assert.equal(enquiryState({status:"Processing",web:{status:"Processing",orderId:"ORD-1001",invoiceNumber:"INV-WEB-1"}}),"Processed");
  assert.equal(enquiryState({status:"cancelled",job:{work:{invoice:{},orderId:"ORD-1"}}}),"Cancelled");
  assert.equal(enquiryState({status:"stitching",job:{work:{invoice:{},orderId:"ORD-1"}}}),"Processed");
  assert.equal(orderKind({job:{kind:"bridal"}}),"Bridal");
  assert.equal(orderKind({job:{kind:"regular"}}),"Custom");
  assert.equal(orderKind({web:{items:[{fulfilment:"make"}]}}),"Made on demand");
  assert.equal(orderKind({web:{madeToOrder:true,items:[{fulfilment:"make"},{fulfilment:"stock"}]}}),"Mixed");
  assert.equal(orderKind({web:{items:[{fulfilment:"stock"}]}}),"Available");
});
