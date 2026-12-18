import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import type { MediaAsset } from '@/types/post';
import i18n from '@/i18n';
import { prepareSocialImage } from '@/lib/socialImage';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toMediaAsset(row: any): MediaAsset {
  return {
    id: row.id,
    url: row.url,
    type: row.type,
    name: row.name,
    size: row.size,
    thumbnailUrl: row.thumbnail_url ?? undefined,
    storagePath: row.storage_path,
  };
}

export function useMediaAssets() {
  const wsId = useWorkspaceId();

  return useQuery({
    queryKey: ['media', wsId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('media_assets')
        .select('*')
        .eq('user_id', wsId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map(toMediaAsset);
    },
    enabled: !!wsId,
  });
}

export function useUploadMedia() {
  const wsId = useWorkspaceId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (picked: File) => {
      const isImage = picked.type.startsWith('image/');
      const isVideo = picked.type.startsWith('video/');
      if (!isImage && !isVideo) throw new Error(i18n.t('Unsupported file type'));
      // Photos are scaled down to 1080p JPEG: what every network shows, and what TikTok requires
      const file = (isImage && (await prepareSocialImage(picked, picked.name))) || picked;

      const ext = file.name.split('.').pop();
      const path = `${wsId!}/${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('media')
        .upload(path, file);
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('media')
        .getPublicUrl(path);

      const { data, error: insertError } = await supabase
        .from('media_assets')
        .insert({
          user_id: wsId!,
          url: publicUrl,
          storage_path: path,
          type: isImage ? 'image' : 'video',
          name: file.name,
          size: file.size,
        })
        .select()
        .single();
      if (insertError) throw insertError;

      return toMediaAsset(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['media'] });
    },
  });
}

export function useDeleteMedia() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, storagePath }: { id: string; storagePath: string }) => {
      await supabase.storage.from('media').remove([storagePath]);
      const { error } = await supabase.from('media_assets').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['media'] });
    },
  });
}
