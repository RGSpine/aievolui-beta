-- CreateTable
CREATE TABLE "ChannelInboundMessage" (
    "id" TEXT NOT NULL,
    "channel" VARCHAR(20) NOT NULL,
    "message_id" VARCHAR(200) NOT NULL,
    "from_hash" VARCHAR(64) NOT NULL,
    "intent" VARCHAR(60),
    "status" VARCHAR(20) NOT NULL DEFAULT 'received',
    "error" VARCHAR(500),
    "reply_text" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChannelInboundMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChannelInboundMessage_channel_message_id_key" ON "ChannelInboundMessage"("channel", "message_id");

-- CreateIndex
CREATE INDEX "ChannelInboundMessage_channel_received_at_idx" ON "ChannelInboundMessage"("channel", "received_at");
