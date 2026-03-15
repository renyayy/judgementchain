-- CreateTable
CREATE TABLE "Proposal" (
    "id" TEXT NOT NULL,
    "blockchainId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "submitterAddress" TEXT NOT NULL,
    "stakingAmount" BIGINT NOT NULL,
    "status" TEXT NOT NULL,
    "classification" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "finalizedAt" TIMESTAMP(3),
    "riskScore" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Proposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vote" (
    "id" TEXT NOT NULL,
    "blockchainId" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "voterAddress" TEXT NOT NULL,
    "vote" TEXT NOT NULL,
    "votedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Whitelist" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "classificationDate" TIMESTAMP(3) NOT NULL,
    "trustScore" INTEGER NOT NULL,
    "voteCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Whitelist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Blacklist" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "classificationDate" TIMESTAMP(3) NOT NULL,
    "trustScore" INTEGER NOT NULL,
    "voteCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Blacklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardDistribution" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "recipientAddress" TEXT NOT NULL,
    "rewardAmount" BIGINT NOT NULL,
    "rewardType" TEXT NOT NULL,
    "distributedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RewardDistribution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_blockchainId_key" ON "Proposal"("blockchainId");

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_url_key" ON "Proposal"("url");

-- CreateIndex
CREATE INDEX "Proposal_status_idx" ON "Proposal"("status");

-- CreateIndex
CREATE INDEX "Proposal_url_idx" ON "Proposal"("url");

-- CreateIndex
CREATE UNIQUE INDEX "Vote_blockchainId_key" ON "Vote"("blockchainId");

-- CreateIndex
CREATE INDEX "Vote_proposalId_idx" ON "Vote"("proposalId");

-- CreateIndex
CREATE UNIQUE INDEX "Whitelist_url_key" ON "Whitelist"("url");

-- CreateIndex
CREATE INDEX "Whitelist_domain_idx" ON "Whitelist"("domain");

-- CreateIndex
CREATE UNIQUE INDEX "Blacklist_url_key" ON "Blacklist"("url");

-- CreateIndex
CREATE INDEX "Blacklist_domain_idx" ON "Blacklist"("domain");

-- CreateIndex
CREATE INDEX "RewardDistribution_proposalId_idx" ON "RewardDistribution"("proposalId");
