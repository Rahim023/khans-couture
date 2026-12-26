import "dotenv/config";
import mongoose from "mongoose";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import {
  demoIds,
  batch,
  development,
  plan,
} from "../services/demoCatalogue.js";

export async function migrate(connection, action = "--dry-run") {
  if (!development(connection.name))
    throw Error(
      "Use NODE_ENV=development, KhansCouture_dev and setup or mongo mode.",
    );
  if (!["--dry-run", "--apply", "--rollback"].includes(action))
    throw Error("Expected --dry-run, --apply or --rollback");
  const products = connection.db.collection("Products");
  const backups = connection.db.collection("KC_DemoBackup_v2");
  const run = async (session) => {
    const rows = await products
      .find({ _id: { $in: demoIds } }, { session })
      .toArray();
    if (rows.length !== demoIds.length)
      throw Error(
        "Expected 69 audited IDs. Found " +
          rows.length +
          ". Stop and review before proceeding.",
      );
    const originals = await backups.find({ batch }, { session }).toArray();
    if (action === "--rollback") {
      if (!originals.length) return { restored: 0 };
      if (originals.length !== demoIds.length)
        throw Error("Incomplete backup. Stop and review.");
      for (const p of rows) {
        const b = originals.find((x) => x._id === p._id);
        if (!b || b.before._id !== p._id || !isDeepStrictEqual(p, b.after))
          throw Error("Changed since conversion. Refusing rollback: " + p._id);
      }
      for (const b of originals)
        await products.replaceOne({ _id: b._id }, b.before, { session });
      await backups.deleteMany({ batch }, { session });
      return { restored: originals.length };
    }
    const work = rows
      .map((before) => ({ before, change: plan(before) }))
      .filter((x) => x.change);
    if (!work.length) return { converted: 0, alreadyConverted: 69 };
    if (work.length !== 69 || originals.length)
      throw Error(
        "Mixed conversion state or previous backup found. Stop and review.",
      );
    const codes = work.map((w) => w.change.set.productCode);
    if (
      await products.findOne(
        { _id: { $nin: demoIds }, productCode: { $in: codes } },
        { session },
      )
    )
      throw Error("A demo code is already in use outside this batch.");
    const report = work.map(({ before, change }) => ({
      id: before._id,
      code: change.set.productCode,
      collections: change.set.collections.join(", "),
      basis: change.basis,
      image: change.placeholder ? "placeholder" : "retained",
    }));
    if (action === "--dry-run") return { report, planned: work.length };
    await backups.insertMany(
      work.map(({ before, change }) => ({
        _id: before._id,
        batch,
        before,
        after: { ...before, ...change.set },
      })),
      { session },
    );
    const outcome = await products.bulkWrite(
      work.map(({ before, change }) => ({
        updateOne: {
          filter: { _id: before._id },
          update: { $set: change.set },
        },
      })),
      { session },
    );
    if (outcome.modifiedCount !== 69)
      throw Error("Unexpected number of changes");
    return { converted: outcome.modifiedCount, backup: backups.collectionName };
  };
  if (action === "--dry-run") return run(undefined);
  const session = await connection.startSession();
  let result;
  try {
    await session.withTransaction(
      async () => {
        result = await run(session);
      },
      { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } },
    );
    return result;
  } finally {
    await session.endSession();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    if (process.argv.length > 3) throw Error("Provide one action only.");
    const action = process.argv[2] || "--dry-run";
    await mongoose.connect(process.env.MONGO_URL, {
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 10000,
    });
    const { report, ...summary } = await migrate(mongoose.connection, action);
    if (report) console.table(report);
    console.log(action, summary);
    if (action === "--dry-run") console.log("No records changed.");
  } catch (e) {
    const safe =
      e.constructor === Error && !/mongodb|password|url|uri/i.test(e.message);
    console.error(
      "Stopped.",
      safe
        ? e.message
        : "Check MongoDB access and transaction support. No standalone writes attempted.",
      e.code || "",
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
