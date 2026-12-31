SET search_path TO demos_app;

-- CreateTable
CREATE TABLE "document_export" (
    "id" UUID NOT NULL,
    "status_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "s3_path" TEXT,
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
    "status_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "s3_path" TEXT,
    "owner_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "document_export_history_pkey" PRIMARY KEY ("revision_id")
);

-- CreateTable
CREATE TABLE "document_export_document" (
    "document_export_id" UUID NOT NULL,
    "document_export_status_id" TEXT NOT NULL,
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
    "document_export_status_id" TEXT NOT NULL,
    "document_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "document_export_document_history_pkey" PRIMARY KEY ("revision_id")
);

-- CreateTable
CREATE TABLE "document_export_status" (
    "id" TEXT NOT NULL,

    CONSTRAINT "document_export_status_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_export_status_id_succeeded_limit" (
    "id" TEXT NOT NULL,

    CONSTRAINT "document_export_status_id_succeeded_limit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_export_id_status_id_key" ON "document_export"("id", "status_id");

-- AddForeignKey
ALTER TABLE "document_export" ADD CONSTRAINT "document_export_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_export" ADD CONSTRAINT "document_export_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "document_export_status"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_export_document" ADD CONSTRAINT "document_export_document_document_export_id_document_expor_fkey" FOREIGN KEY ("document_export_id", "document_export_status_id") REFERENCES "document_export"("id", "status_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_export_document" ADD CONSTRAINT "document_export_document_document_export_status_id_fkey" FOREIGN KEY ("document_export_status_id") REFERENCES "document_export_status_id_succeeded_limit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_export_document" ADD CONSTRAINT "document_export_document_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_export_status_id_succeeded_limit" ADD CONSTRAINT "document_export_status_id_succeeded_limit_id_fkey" FOREIGN KEY ("id") REFERENCES "document_export_status"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
    s3_path IS NULL OR trim(s3_path) != ''
);

ALTER TABLE
    demos_app.document_export
ADD CONSTRAINT
    check_document_export_s3_path_matches_status
CHECK (
    (status_id = 'Succeeded' AND s3_path IS NOT NULL)
    OR (status_id IN ('Pending', 'Failed') AND s3_path IS NULL)
);

INSERT INTO demos_app.document_export_status ("id")
VALUES
    ('Pending'),
    ('Failed'),
    ('Succeeded');

INSERT INTO demos_app.document_export_status_id_succeeded_limit ("id")
VALUES
    ('Succeeded');

INSERT INTO demos_app.permission ("id", "grant_level_id")
VALUES
    ('Export Documents', 'System');

INSERT INTO demos_app.role_permission ("role_id", "grant_level_id", "permission_id")
VALUES
    ('Admin User', 'System', 'Export Documents'),
    ('CMS User', 'System', 'Export Documents');
