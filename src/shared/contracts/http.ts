import { z } from 'zod';
export const errors = {
  VALIDATION_ERROR: [400, '输入无效'],
  BAD_REQUEST: [400, '请求无效'],
  UNAUTHENTICATED: [401, '需要认证'],
  FORBIDDEN: [403, '禁止访问'],
  NOT_FOUND: [404, '资源不存在'],
  CONFLICT: [409, '资源冲突'],
  UNSUPPORTED_MEDIA_TYPE: [415, '不支持的媒体类型'],
  RATE_LIMITED: [429, '请求过于频繁'],
  INTERNAL_ERROR: [500, '服务内部错误'],
  SERVICE_UNAVAILABLE: [503, '服务暂不可用'],
} as const;
export type Code = keyof typeof errors;
export const failure = z.strictObject({
  success: z.literal(false),
  error: z.strictObject({
    code: z.enum(Object.keys(errors).filter((key): key is Code => Object.hasOwn(errors, key))),
    message: z.string(),
  }),
  requestId: z.uuidv4(),
});
export const success = <T extends string>(status: T) =>
  z.strictObject({ success: z.literal(true), data: z.strictObject({ status: z.literal(status) }) });
export const live = success('ok');
export const ready = success('ready');
export type Health = z.infer<typeof live>;
export const HEALTH = '/api/v1/health';
