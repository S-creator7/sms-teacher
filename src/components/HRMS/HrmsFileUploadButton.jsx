import React, { useState } from "react";
import { toast } from "react-hot-toast";
import { LuRefreshCw, LuUpload } from "react-icons/lu";
import { uploadHrmsFile } from "../../Utility/hrmsApi";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (@fastify/multipart limit)

export const HRMS_ALLOWED_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "tiff",
  "heic",
  "heif",
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "csv",
  "odt",
];

export const HRMS_IMAGE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "tiff",
  "heic",
  "heif",
];

const DEFAULT_ACCEPT = HRMS_ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",");

/**
 * Compact file-upload button backed by POST /v1/teacher/hrms/upload-file.
 * Passes { url, name, size, type } to onUploaded without altering form layout.
 */
export default function HrmsFileUploadButton({
  onUploaded,
  accept = DEFAULT_ACCEPT,
  allowedExtensions = HRMS_ALLOWED_EXTENSIONS,
  label = "Upload",
  disabled = false,
}) {
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error("File too large! Maximum size is 10 MB.");
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!allowedExtensions.includes(ext)) {
      toast.error(`Invalid file type (.${ext || "unknown"}).`);
      return;
    }

    try {
      setUploading(true);
      const uploaded = await uploadHrmsFile(file);
      onUploaded?.(uploaded);
      toast.success("File uploaded successfully");
    } catch (err) {
      toast.error(
        err.response?.data?.message || err.message || "File upload failed"
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <label
      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-semibold shrink-0 transition ${
        disabled || uploading ? "opacity-60 pointer-events-none" : "cursor-pointer"
      }`}
      title="Upload file (Max 10 MB)"
    >
      {uploading ? (
        <LuRefreshCw className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <LuUpload className="w-3.5 h-3.5" />
      )}
      <span>{uploading ? "Uploading..." : label}</span>
      <input
        type="file"
        accept={accept}
        disabled={disabled || uploading}
        onChange={handleFileChange}
        className="hidden"
      />
    </label>
  );
}
