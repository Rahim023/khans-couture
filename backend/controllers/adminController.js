import {adminNumber} from "../services/idService.js";
import {availability} from "../services/websiteOrders.js";
import {snapshotCost} from "../services/orderCosts.js";
import { saveContact, contactError } from "../services/webContact.js";
import {enrich,attributes,syncReference} from "../services/catalogueSettings.js";
import crypto from "crypto";
import ExcelJS from "exceljs";
import Order from "../models/orders.js";
import Product from "../models/Products.js";
import User from "../models/User.js";
import CustomOrder from "../models/CustomOrder.js";
import { nextCustomerId, nextEnquiryId } from "../services/idService.js";
import {mode,withStock,database} from "../services/inventory.js";
import {fields} from "../services/productFields.js";
import {parseBulkProductEdit,validateBulkProduct} from "../services/bulkProductEdit.js";
import { uploadImageDetails } from "../services/imageUpload.js";

const cleanText = (value) => String(value ?? "").trim();

export const getAdminOverview = async (req, res) => {
  try {
    const [orders, products, users, customOrders, revenueRows] = await Promise.all([
      Order.countDocuments({ orderId: { $exists: true }, status: { $ne: "Pending" } }),
      Product.countDocuments({status:{$ne:"archived"}}),
      User.countDocuments(),
      CustomOrder.countDocuments({ orderId: { $exists: true } }),
      Order.aggregate([
        { $match: { status: { $nin: ["Pending","Cancelled"] } } },
        { $group: { _id: null, revenue: { $sum: "$totalINR" } } },
      ]),
    ]);
    const pendingOrders = await Order.countDocuments({ status: "Pending" });
    res.json({
      orders,
      products,
      users,
      customOrders: customOrders + (mode()==="postgres" ? await database().query('SELECT count(*)::int AS n FROM "Enquiry" WHERE "tailoringId" IS NOT NULL').then(r=>r.rows[0].n).catch(()=>0) : 0),
      pendingOrders,
      revenue: revenueRows[0]?.revenue || 0,
    });
  } catch (error) {
    res.status(500).json({ message: "Unable to load dashboard data." });
  }
};

export const getAdminOrders = async (req, res) => {
  try {
    const orders = await Order.find().select("+consultationPlan").populate("user", "username email phone").sort({ createdAt: -1 }).lean();
    res.json(await availability(orders));
  } catch { res.status(503).json({message:"Unable to check current stock. Refresh before taking payment."}); }
};

export const getAdminProducts = async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 }).lean();
    res.json(await enrich(await withStock(products,true)));
  } catch { res.status(503).json({message:"Cannot load product inventory."}); }
};

export const getAdminCustomOrders = async (req, res) => {
  const orders = await CustomOrder.find().sort({ createdAt: -1 });
  res.json(orders);
};

export const getAdminUsers = async (req, res) => {
  const users = await User.find().select("username email phone customerId adminId role emailVerified createdAt country postalCode").sort({ createdAt: -1 }).lean();
  res.json(users);
};

export const updateAdminUserRole = async (req, res) => {
  const role = cleanText(req.body.role);
  if (!["customer", "admin"].includes(role)) return res.status(400).json({ message: "Invalid role" });
  const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select("username email phone customerId adminId role emailVerified createdAt country postalCode");
  if (!user) return res.status(404).json({ message: "User not found" });
  if(role==="admin")user.adminId=await adminNumber(user);
  res.json(user);
};

export const deleteAdminUser = async (req, res) => {
  if (String(req.user._id) === String(req.params.id)) {
    return res.status(400).json({ message: "You cannot delete your own account" });
  }
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json({ success: true });
};


async function productPhoto(file,title){
 const [image]=await uploadImageDetails([file],"khans_couture/products");
 return {...image,type:"front",alt:title,isPrimary:true,displayOrder:0};
}
export const createAdminProduct=async(req,res)=>{
 try{
  const data=fields({...req.body,category:req.body.category||"Garment"},true);
  if(req.body.attributes)Object.assign(data,attributes(JSON.parse(req.body.attributes)));
  if(!req.file)throw Error("Please upload a product photo");
  if(mode()==="postgres"&&data.stock)throw Error("Set opening balances in Inventory");
  const id=crypto.randomUUID();
  const product=new Product({...data,_id:id,productCode:data.productCode||id,
   status:data.status||"draft",schemaVersion:2,merchandising:{isFeatured:!!data.trending}});
  await product.validate();
  const photo=await productPhoto(req.file,product.title);
  product.img=photo.url;product.images=[photo];
  await product.save();
  res.status(201).json(product);
 }catch(e){res.status(400).json({message:e.message})}
};
export const updateAdminProduct=async(req,res)=>{
 try{
  const updates=fields(req.body);
  if(req.body.attributes)Object.assign(updates,attributes(JSON.parse(req.body.attributes)));
  if(mode()==="postgres"&&updates.stock!==undefined)throw Error("Change stock in Inventory");
  const current=await Product.findById(req.params.id).lean();
  if(current?.isDemo)return res.status(409).json({message:"Preview products are read-only. Create a real product separately."});
  if(!current)return res.status(404).json({message:"Product not found"});
  if(current.sellingUnit==="metre" && updates.collections && !updates.collections.includes("unstitched")) throw Error("Keep metre stock in the unstitched collection.");
  if(current.status==="draft" && updates.status==="published" && Number(updates.price ?? current.price)<=0)throw Error("Set a positive selling price before publishing.");
  if(current.status==="archived")return res.status(409).json({message:"Restore this product before editing it."});
  if(mode()!=="mongo"&&["productCode","sellingUnit","fulfillmentType","pricingType"].some(k=>k in updates&&updates[k]!==current[k]))throw Error("Reference fields are locked during inventory management");
  if(updates.trending!==undefined)updates["merchandising.isFeatured"]=updates.trending;
  if(req.file){
   const photo=await productPhoto(req.file,updates.title||current.title);
   updates.img=photo.url;
   const images=current.images||[];
   const primary=Math.max(0,images.findIndex(i=>i.isPrimary));
   updates.images=[photo,...images.filter((_,i)=>i!==primary).map((img,i)=>({...img,isPrimary:false,displayOrder:i+1}))];
  }
  if(req.body.attributes){
    if(updates.fabric)updates.fabric={...current.fabric,...updates.fabric};
    if(updates.embroidery)updates.embroidery={...current.embroidery,...updates.embroidery};
  }
  if(req.body.attributes || req.body.cost != null || updates.price != null || updates.title != null)
    await syncReference(current,updates,req.body.cost);
  const product=await Product.findOneAndUpdate(
    {_id:req.params.id,status:{$ne:"archived"}},{$set:updates},{new:true,runValidators:true});
  if(!product)return res.status(409).json({message:"Product changed. Refresh the catalogue."});
  res.json(product);
 }catch(e){res.status(400).json({message:e.message})}
};
export const bulkEditAdminProducts = async (req,res) => {
 let edit;
 try { edit = parseBulkProductEdit(req.body, mode()); }
 catch(e) { return res.status(400).json({message:e.message}); }
 try {
  const products = await Product.find({_id:{$in:edit.ids}}).lean();
  const current = new Map(products.map(p=>[String(p._id),p]));
  const results = [];
  // Each selected row is validated independently, with an explicit result.
  // Financial reference values and catalogue metadata are synchronized per product.
  for (const id of edit.ids) {
   const product = current.get(id);
   let connection;
   try {
    const {updates,cost} = validateBulkProduct(product,edit);
    // Lock and update only the selected financial columns. Roll back the SQL
    // change if the corresponding catalogue update cannot be saved.
    if (mode()!=="mongo" && (cost !== undefined || updates.price !== undefined)) {
      connection=await database().connect();
      await connection.query("BEGIN");
      const reference=await connection.query(
        `UPDATE "ProductReference" SET "sellingPriceInr"=COALESCE($1,"sellingPriceInr"),
          "costPriceInr"=COALESCE($2,"costPriceInr"),"updatedAt"=NOW()
          WHERE "sourceType"='products' AND "sourceId"=$3`,
        [updates.price??null,cost??null,id]
      );
      if(!reference.rowCount&&cost!==undefined) throw Error("Create an opening SKU in Inventory before setting cost.");
    }
    const guard={_id:id,status:{$ne:"archived"},isDemo:{$ne:true},...(product.updatedAt?{updatedAt:product.updatedAt}:{})};
    const saved = await Product.findOneAndUpdate(
      guard,Object.keys(updates).length?{$set:updates}:{$currentDate:{updatedAt:true}},
      {new:true,runValidators:true}
    );
    if (!saved) throw Error("Product changed. Refresh and try again.");
    if(connection)await connection.query("COMMIT");
    results.push({id,title:product.title,ok:true});
   } catch(e) {
    if(connection)await connection.query("ROLLBACK").catch(()=>{});
    results.push({id,title:product?.title||id,ok:false,message:e.message||"Could not update this product."});
   } finally { connection?.release(); }
  }
  return res.json({results});
 } catch {
  return res.status(503).json({message:"Could not load selected products. Refresh before retrying."});
 }
};
export const deleteAdminProduct=async(req,res)=>{
 try{
  const product=await Product.findOneAndUpdate({_id:req.params.id,isDemo:{$ne:true}},{$set:{status:"archived"}},{new:true});
  if(!product)return res.status(404).json({message:"Product not found"});
  res.json({success:true});
 }catch{res.status(500).json({message:"Unable to archive product."})}
};
export {manageWebsite as updateAdminOrder} from "../services/websiteOrders.js";

export const updateAdminCustomOrder = async (req, res) => {
  const allowed = ["Pending", "In Progress", "Completed"];
  if (req.body.status && !allowed.includes(req.body.status)) {
    return res.status(400).json({ message: "Invalid custom order status" });
  }
  const updates = { ...req.body, cancelledAt: undefined, cancelledReason: undefined };
  const order = await CustomOrder.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!order) return res.status(404).json({ message: "Custom order not found" });
  res.json(order);
};

export const createAdminOrder = async (req, res) => {
  try {
    const { customer, shippingAddress, items } = req.body;
    if (!customer?.name || !customer?.email || !customer?.phone) return res.status(400).json({ message: "Customer name, email, and phone are required" });
    if (!shippingAddress?.addressLine1 || !shippingAddress?.city || !shippingAddress?.postalCode || !shippingAddress?.country) return res.status(400).json({ message: "Complete shipping address is required" });
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ message: "At least one item is required" });

    let user = await User.findOne({ email: cleanText(customer.email).toLowerCase() });
    if (!user) {
      const account = {
        username: cleanText(customer.name),
        email: cleanText(customer.email).toLowerCase(),
        password: crypto.randomBytes(16).toString("hex"),
        phone: cleanText(customer.phone),
        postalCode: cleanText(shippingAddress.postalCode),
        country: cleanText(shippingAddress.country),
        customerId: await nextCustomerId(),
      };
      user = await saveContact(account,null,key=>User.create({...account,phoneKey:key}));
    } else if (!user.customerId) {
      user.customerId = await nextCustomerId();
      await user.save();
    }

    const normalizedItems = items.map((item) => ({
      productId: cleanText(item.productId || item.id),
      title: cleanText(item.title),
      price: Number(item.price || 0),
      quantity: Number(item.quantity || 1),
      size: cleanText(item.size),
      colour: cleanText(item.colour || item.color),
      sku: cleanText(item.sku),
      img: cleanText(item.img),
    }));
    if (normalizedItems.some((item) => !item.productId || !item.title || item.price < 0 || item.quantity < 1 || !item.size)) {
      return res.status(400).json({ message: "Every item needs a product, title, size, positive quantity, and valid price" });
    }

    const totalINR = normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const order = await Order.create({
      enquiryId: await nextEnquiryId(),
      source:"Admin",paidPaise:0,
      user: user._id,
      customer: {
        userId: String(user._id),
        customerId: user.customerId,
        name: cleanText(customer.name),
        email: cleanText(customer.email).toLowerCase(),
        phone: cleanText(customer.phone),
        username: cleanText(customer.name),
      },
      shippingAddress: {
        firstName: cleanText(shippingAddress.firstName || shippingAddress.fullName || customer.name.split(" ")[0]),
        lastName: cleanText(shippingAddress.lastName || customer.name.split(" ").slice(1).join(" ") || "Customer"),
        addressLine1: cleanText(shippingAddress.addressLine1),
        addressLine2: cleanText(shippingAddress.addressLine2),
        city: cleanText(shippingAddress.city),
        state: cleanText(shippingAddress.state),
        postalCode: cleanText(shippingAddress.postalCode),
        country: cleanText(shippingAddress.country),
      },
      items: normalizedItems,
      merchandiseCostPaise: await snapshotCost(normalizedItems),
      totalINR,
      status: "Pending",
    });
    res.status(201).json(order);
  } catch (error) {
    if (contactError(res,error)) return;
    res.status(400).json({ message: error.message });
  }
};

const appendWorkbookSheet = (workbook, sheetName, headers, dataRows, dataType) => {
  let worksheet = workbook.getWorksheet(sheetName);
  if (!worksheet) {
    worksheet = workbook.addWorksheet(sheetName);
    worksheet.addRow(headers);
  }

  const existingHeaders = worksheet.getRow(1).values.slice(1).map(cleanText);
  if (existingHeaders.length && existingHeaders.join("\u0000") !== headers.join("\u0000")) {
    throw new Error(`The "${sheetName}" sheet does not match the ${dataType} format.`);
  }

  const existingKeys = new Set([]);
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = row.values.slice(1);
    existingKeys.add(dataType === "customer"
      ? `customer:${cleanText(values[0])}`
      : `order:${cleanText(values[0])}|${cleanText(values[1])}|${cleanText(values[8])}|${cleanText(values[9])}|${cleanText(values[10])}`);
  });
  const newRows = dataRows.filter((row) => {
    const key = dataType === "customer"
      ? `customer:${cleanText(row[0])}`
      : `order:${cleanText(row[0])}|${cleanText(row[1])}|${cleanText(row[8])}|${cleanText(row[9])}|${cleanText(row[10])}`;
    if (!cleanText(row[0]) || existingKeys.has(key)) return false;
    existingKeys.add(key);
    return true;
  });
  newRows.forEach((row) => worksheet.addRow(row));
  worksheet.columns.forEach((column) => {
    column.width = Math.max(column.header?.length || 16, 16);
  });
};

export const exportNewOrdersToWorkbook = async (req, res) => {
  try {
    const rawDataType = cleanText(req.body.dataType).toLowerCase();
    const dataType = ["all", "export all data", "export_all", "everything"].includes(rawDataType)
      ? "all"
      : ["customer", "customers"].includes(rawDataType)
        ? "customers"
        : ["order", "orders", "readymade", "custom"].includes(rawDataType)
          ? "orders"
          : rawDataType;
    const sheetName = cleanText(req.body.sheetName);
    if (!["customers", "orders", "all"].includes(dataType)) return res.status(400).json({ message: "Choose Customers, Orders, or Export All Data" });

    const requestedName = sheetName || (dataType === "orders" ? "Orders" : dataType === "customers" ? "Customers" : "Customers");
    if (requestedName.length > 31) return res.status(400).json({ message: "Sheet name must be 31 characters or fewer" });

    const workbook = new ExcelJS.Workbook();
    if (req.file?.buffer) {
      await workbook.xlsx.load(req.file.buffer);
    }

    const customerHeaders = ["Customer ID", "Name", "Email", "Phone", "Role", "Country", "Postal Code", "Created At"];
    const customers = await User.find().sort({ createdAt: 1 }).lean();
    const customerRows = customers.map((customer) => [
      customer.customerId || "", customer.username || "", customer.email || "", customer.phone || "",
      customer.role || "customer", customer.country || "", customer.postalCode || "", customer.createdAt || "",
    ]);

    const orderHeaders = [
      "Order ID", "Order Type", "Order Date", "Customer ID", "Customer Name", "Email", "Phone", "Status",
      "Product / Outfit", "Size", "Quantity", "Unit Price", "Line Total", "Address", "City", "State",
      "Postal Code", "Country", "Delivery Date", "Fabric Preference", "Color", "Budget",
      "Special Instructions", "Reference Images",
    ];
    const orderRows = [];
    const normalOrders = await Order.find({orderId:{$exists:true},status:{$ne:"Pending"}}).sort({ createdAt: 1 }).lean();
    for (const order of normalOrders) {
      const address = order.shippingAddress || {};
      const addressText = [address.addressLine1, address.addressLine2].filter(Boolean).join(", ");
      const items = order.items?.length ? order.items : [null];
      for (const item of items) {
        orderRows.push([
          order.orderId || order._id, "Readymade", order.confirmedAt || order.createdAt || "", order.customer?.customerId || "",
          order.customer?.name || "", order.customer?.email || "", order.customer?.phone || "", order.status || "",
          item?.title || "", item?.size || "", Number(item?.quantity || 0), Number(item?.price || 0),
          Number(item?.price || 0) * Number(item?.quantity || 0), addressText, address.city || "",
          address.state || "", address.postalCode || "", address.country || "", "", "", "", "", "",
        ]);
      }
    }
    const customOrders = await CustomOrder.find({orderId:{$exists:true}}).sort({ createdAt: 1 }).lean();
    for (const order of customOrders) {
      orderRows.push([
        order.orderId || "", "Custom", order.createdAt || "", order.customerId || "", order.fullName || "",
        order.email || "", order.phone || "", order.status || "Pending", order.outfitType || "",
        "", "", "", "", order.address || "", "", "", "", "", order.deliveryDate || "",
        order.fabricPreference || "", order.color || "", order.budget || "",
        order.specialInstructions || "", (order.designImages || []).join(", "),
      ]);
    }

    if (dataType === "customers") {
      appendWorkbookSheet(workbook, requestedName, customerHeaders, customerRows, "customer");
    } else if (dataType === "orders") {
      appendWorkbookSheet(workbook, requestedName, orderHeaders, orderRows, "order");
    } else {
      appendWorkbookSheet(workbook, "Customers", customerHeaders, customerRows, "customer");
      appendWorkbookSheet(workbook, "Orders", orderHeaders, orderRows, "order");
    }

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader("Content-Disposition", `attachment; filename="Khan-Couture-${dataType}-${Date.now()}.xlsx"`);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to export workbook" });
  }
};
