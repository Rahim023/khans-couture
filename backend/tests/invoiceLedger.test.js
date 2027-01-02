import test from "node:test";
import assert from "node:assert/strict";
import Order from "../models/orders.js";
import Sequence from "../models/Sequence.js";
import {invoiceRegister, invoiceRow, invoiceSummary} from "../services/invoiceLedger.js";
import {nextInvoiceNumber} from "../services/invoiceNumber.js";

const issued="2027-01-01T22:50:00Z";
function snapshot(number,total,paid,name) {
  return {number,date:issued,total,paid,due:total-paid,buyer:{name},lines:[],payments:{Cash:paid}};
}

test("One source per issued invoice reconciles the four-invoice showroom and website example", async t=>{
  t.mock.method(Order,"find",()=>({select:()=>({lean:async()=>[
    {invoice:snapshot("KC-WEB-000003",300000,300000,"Website customer"),orderId:"ORD-10002",status:"Ordered",paidPaise:300000,madeToOrder:true,payments:[{method:"UPI",amount:300000}]},
  ]})}));
  const db={query:async sql=>{
    if(sql.includes('FROM "Enquiry"'))return {rows:[
      {jobId:"job1",source:"showroom",kind:"regular",invoice:snapshot("KC-STUDIO-000004",2000000,900000,"Outstanding customer"),orderId:"ORD-10003",status:"advance_received",payments:[{amount:900000,method:"Cash"}]},
      {jobId:"job2",source:"website",kind:"regular",invoice:snapshot("KC-STUDIO-000001",50000,50000,"Website custom"),orderId:"ORD-10001",status:"advance_received",payments:[{amount:50000,method:"UPI"}]},
    ]};
    if(sql.includes('FROM "Invoice"'))return {rows:[
      {saleId:"pos",status:"confirmed",invoice:snapshot("KC-POS-000001",5000000,5000000,"Showroom customer")},
    ]};
    throw Error("Unexpected query");
  }};
  const rows=await invoiceRegister(db);
  assert.equal(rows.length,4);
  assert.deepEqual(invoiceSummary(rows),{count:4,billed:7350000,received:6250000,outstanding:1100000,unknown:0,debtors:1,cancelled:0});
  assert.deepEqual(invoiceSummary(rows.filter(r=>r.source==="showroom")),{count:2,billed:7000000,received:5900000,outstanding:1100000,unknown:0,debtors:1,cancelled:0});
  assert.deepEqual(invoiceSummary(rows.filter(r=>r.source==="website")),{count:2,billed:350000,received:350000,outstanding:0,unknown:0,debtors:0,cancelled:0});
  assert.equal(rows.find(r=>r.due>0).name,"Outstanding customer");
  assert(rows.every(r=>r.day==="2027-01-02"));
  assert(rows.some(r=>r.number==="KC-STUDIO-000004"),"existing issued numbers remain unchanged");
});

test("Adjusted returns and refunds, cancelled and inconsistent balances",()=>{
  const returned=invoiceRow({source:"showroom",kind:"POS",status:"partially_returned",invoice:{
    ...snapshot("INV-SR-000010",800,600,"Customer"),
    payments:{Cash:800},refunded:200,activity:[{type:"return",method:"Cash",refund:200}],
  }});
  assert.deepEqual(returned.methods,[{method:"CASH",amount:600}]);
  const cancelled=invoiceRow({source:"website",status:"Cancelled",invoice:snapshot("INV-WEB-000010",300,100,"Cancelled")});
  const unknown=invoiceRow({source:"website",status:"Ordered",paidPaise:100,payments:[{amount:50,method:"Cash"}],invoice:snapshot("INV-WEB-000011",300,100,"Mismatch")});
  assert.equal(unknown.paid,null);
  assert.equal(unknown.due,null);
  assert.deepEqual(invoiceSummary([returned,cancelled,unknown]),{count:2,billed:1100,received:600,outstanding:200,unknown:1,debtors:1,cancelled:1});
});

test("All new invoices share a single persistent counter across channels",async t=>{
  let value=0;
  t.mock.method(Sequence,"findByIdAndUpdate",async (key,update,options)=>{
    assert.equal(key,"invoice-global");
    assert.deepEqual(update,{$inc:{value:1}});
    assert.equal(options.upsert,true);
    return {value:++value};
  });
  assert.equal(await nextInvoiceNumber("showroom"),"KC-INV-0001");
  assert.equal(await nextInvoiceNumber("website"),"KC-INV-0002");
  assert.equal(await nextInvoiceNumber("showroom"),"KC-INV-0003");
  assert.equal(await nextInvoiceNumber("website"),"KC-INV-0004");
  await assert.rejects(()=>nextInvoiceNumber("invalid"));
  const numbers=await Promise.all(Array.from({length:30},(_,i)=>nextInvoiceNumber(i%2?"website":"showroom")));
  assert.equal(new Set(numbers).size,30);
  assert.equal(numbers.at(-1),"KC-INV-0034");
  value=9999;
  assert.equal(await nextInvoiceNumber("website"),"KC-INV-10000");
});

test("First-use duplicate key race retries the same global counter",async t=>{
  let attempts=0;
  t.mock.method(Sequence,"findByIdAndUpdate",async key=>{
    assert.equal(key,"invoice-global");
    if(!attempts++)throw Object.assign(Error("duplicate key"),{code:11000});
    return {value:2};
  });
  assert.equal(await nextInvoiceNumber("website"),"KC-INV-0002");
  assert.equal(attempts,2);
});
