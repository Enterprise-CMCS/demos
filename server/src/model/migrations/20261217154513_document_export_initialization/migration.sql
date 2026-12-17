SET search_path TO demos_app;

-- CreateTable
CREATE TABLE "document_export" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "s3_path" TEXT NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "document_export_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_export_history" (
    "revision_id" SERIAL NOT NULL,
    "revision_type" "revision_type_enum" NOT NULL,
    "modified_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "s3_path" TEXT NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "document_export_history_pkey" PRIMARY KEY ("revision_id")
);

-- CreateTable
CREATE TABLE "document_export_document" (
    "document_export_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_export_document_pkey" PRIMARY KEY ("document_export_id","document_id")
);

-- CreateTable
CREATE TABLE "document_export_document_history" (
    "revision_id" SERIAL NOT NULL,
    "revision_type" "revision_type_enum" NOT NULL,
    "modified_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "document_export_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "document_export_document_history_pkey" PRIMARY KEY ("revision_id")
);

-- AddForeignKey
ALTER TABLE "document_export" ADD CONSTRAINT "document_export_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_export_document" ADD CONSTRAINT "document_export_document_document_export_id_fkey" FOREIGN KEY ("document_export_id") REFERENCES "document_export"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_export_document" ADD CONSTRAINT "document_export_document_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE
    demos_app.document_export
ADD CONSTRAINT
    check_non_empty_name
CHECK (
    trim(name) != ''
);

ALTER TABLE
    demos_app.document_export
ADD CONSTRAINT
    check_non_empty_s3_path
CHECK (
    trim(s3_path) != ''
);
