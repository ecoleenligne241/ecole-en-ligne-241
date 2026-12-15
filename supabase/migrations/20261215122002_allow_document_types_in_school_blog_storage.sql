-- Allow common document formats in the existing private school-blog bucket.
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg','image/png','image/webp',
  'application/pdf','application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text','application/vnd.oasis.opendocument.spreadsheet',
  'text/plain','text/csv'
]::text[]
where id='school-blog';