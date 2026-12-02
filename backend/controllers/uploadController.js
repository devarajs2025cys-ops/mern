export function uploadFile(req, res, next) {
  if (!req.file) {
    res.status(400);
    return next(new Error('A file is required.'));
  }

  return res.status(201).json({
    message: 'File uploaded successfully.',
    file: {
      originalName: req.file.originalname,
      filename: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      url: `/api/uploads/files/${req.file.filename}`,
    },
  });
}
