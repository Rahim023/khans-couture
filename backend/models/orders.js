import mongoose from "mongoose";

const shippingAddressSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  addressLine1: { type: String, required: true },
  addressLine2: String,
  city: { type: String, required: true },
  state: String,
  postalCode: { type: String, required: true },
  country: { type: String, required: true },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderId: { type: String, unique: true, sparse: true },
  user: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "User" },

  customer: {
    userId: String,
    customerId: String,
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    username: String,
  },

  enquiryId: { type: String, unique: true, sparse: true },
  consultationPlan: {type: [String], default: undefined, select: false},
  paymentRecorded: Boolean, neededBy: String, parentEnquiry: String, deferred: [mongoose.Schema.Types.Mixed],
  unavailable: Boolean, madeToOrder: Boolean, consulting: Boolean,
  invoiceNumber: String, invoice: { type: mongoose.Schema.Types.Mixed, select: false },
  confirmedAt: Date,
  checkoutKey:{type:String,unique:true,sparse:true},
  fingerprint:String,source:String,customerNote:String,deliveryText:String,
  merchandiseCostPaise: {type:Number,select:false},
  stockTask: {type:mongoose.Schema.Types.Mixed,select:false},
  stockDeducted: Boolean,
  revision:{type:Number,default:0},paidPaise:Number,
  payments:[{amount:Number,at:Date,method:String,actor:String}],
  hiddenByCustomer:Boolean,deliveredAt:Date,
  shippingAddress: { type: shippingAddressSchema, required: function(){return !this.checkoutKey} },

  items: [
    {
      productId: { type: String, required: true },
      title: String,
      price: Number,
      stitching: Boolean, sellingUnit: String,
      quantity: Number,
      size: String,
      colour: String,
      fulfilment: String,
      sku: String,
      img: String
    }
  ],

  totalINR: { type: Number, required: true },
  status: { type: String, default: "Ordered" },

  cancelledReason: String,
  cancelledAt: Date,
  exportedAt: Date,
}, { timestamps: true });

orderSchema.index({ "stockTask.id": 1 }, { sparse: true });

export default mongoose.model("Order", orderSchema);
