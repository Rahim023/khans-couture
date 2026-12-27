CREATE TABLE "Enquiry" (
 "id" TEXT PRIMARY KEY, "reference" TEXT NOT NULL UNIQUE, "requestKey" TEXT NOT NULL UNIQUE,
 "fingerprint" TEXT NOT NULL, "kind" TEXT NOT NULL, "source" TEXT NOT NULL,
 "contact" TEXT NOT NULL, "phone" TEXT NOT NULL, "details" JSONB NOT NULL, "consent" BOOLEAN NOT NULL DEFAULT false,
 "followUp" TIMESTAMP(3), "customerId" TEXT REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "tailoringId" TEXT UNIQUE REFERENCES "TailoringOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "work" JSONB NOT NULL, "version" INTEGER NOT NULL DEFAULT 0,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Enquiry_createdAt_idx" ON "Enquiry"("createdAt");
CREATE INDEX "Enquiry_followUp_idx" ON "Enquiry"("followUp");
CREATE INDEX "Enquiry_customerId_idx" ON "Enquiry"("customerId");
