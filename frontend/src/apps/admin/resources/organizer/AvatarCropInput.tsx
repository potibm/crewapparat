import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useInput, useNotify } from "react-admin";
import Cropper, { type Area } from "react-easy-crop";
import {
  Avatar,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Slider,
  Stack,
  Typography,
} from "@mui/material";
import UploadIcon from "@mui/icons-material/Upload";
import DeleteIcon from "@mui/icons-material/Delete";
import { cropAvatar } from "./avatarCrop.logic";

const MAX_ZOOM = 4;

interface AvatarValue {
  src?: string;
  title?: string;
  rawFile?: File;
}

interface PendingImage {
  src: string;
  name: string;
}

interface AvatarCropInputProps {
  source: string;
  label?: string;
}

/**
 * Avatar upload with a square cropper: after picking a file the user chooses
 * the visible area and zoom, and only the cropped JPEG is uploaded.
 */
export const AvatarCropInput = ({
  source,
  label = "Avatar",
}: AvatarCropInputProps) => {
  const { field } = useInput({ source });
  const notify = useNotify();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pending, setPending] = useState<PendingImage | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);

  const value = field.value as AvatarValue | null | undefined;

  // Object URLs of picked files are released when they are replaced.
  useEffect(() => {
    const src = pending?.src;

    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  }, [pending]);

  const previewSrc = value?.src;

  useEffect(
    () => () => {
      if (previewSrc?.startsWith("blob:")) URL.revokeObjectURL(previewSrc);
    },
    [previewSrc],
  );

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify("Please choose an image file", { type: "warning" });

      return;
    }

    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
    setPending({ src: URL.createObjectURL(file), name: file.name });
  };

  const handleApply = async () => {
    if (!pending || !area) return;

    setSaving(true);
    try {
      const file = await cropAvatar(pending.src, area, pending.name);
      field.onChange({
        rawFile: file,
        src: URL.createObjectURL(file),
        title: file.name,
      });
      setPending(null);
    } catch {
      notify("Could not crop the image", { type: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2} sx={{ alignItems: "flex-start" }}>
      <Typography variant="subtitle2">{label}</Typography>
      <Avatar
        src={previewSrc}
        variant="rounded"
        sx={{ width: 160, height: 160 }}
        alt={label}
      />
      <Stack direction="row" spacing={1}>
        <Button
          variant="outlined"
          startIcon={<UploadIcon />}
          onClick={() => fileInputRef.current?.click()}
        >
          {previewSrc ? "Change picture" : "Upload picture"}
        </Button>
        {previewSrc && (
          <Button
            color="error"
            startIcon={<DeleteIcon />}
            onClick={() => field.onChange(null)}
          >
            Remove
          </Button>
        )}
      </Stack>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/gif"
        hidden
        onChange={handleFile}
        data-testid="avatar-file-input"
      />

      <Dialog
        open={!!pending}
        onClose={() => !saving && setPending(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Crop picture</DialogTitle>
        <DialogContent>
          <Box
            sx={{
              position: "relative",
              width: "100%",
              height: 360,
              bgcolor: "grey.900",
            }}
          >
            {pending && (
              <Cropper
                image={pending.src}
                crop={crop}
                zoom={zoom}
                maxZoom={MAX_ZOOM}
                aspect={1}
                cropShape="rect"
                showGrid={false}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_area, pixels) => setArea(pixels)}
              />
            )}
          </Box>
          <Stack
            direction="row"
            spacing={2}
            sx={{ alignItems: "center", mt: 2 }}
          >
            <Typography variant="body2">Zoom</Typography>
            <Slider
              value={zoom}
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              onChange={(_event, next) => setZoom(next as number)}
              aria-label="Zoom"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPending(null)} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleApply()}
            disabled={saving || !area}
          >
            Use picture
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
