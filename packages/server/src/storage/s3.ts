import { createReadStream, createWriteStream } from "node:fs"
import { stat } from "node:fs/promises"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { contentDisposition, type ObjectStorage, type SignedRequest } from "./types"

export type S3Options = {
  bucket: string
  region: string
  endpoint?: string
  accessKeyId?: string
  secretAccessKey?: string
  forcePathStyle: boolean
  /** Address browsers use for signed URLs, when it differs from `endpoint` (e.g. Docker). */
  publicEndpoint?: string
}

/**
 * Private S3-compatible storage (AWS S3, Cloudflare R2, MinIO, Backblaze B2…). The bucket must
 * block public access and enable encryption at rest; see infra/README.md.
 */
export class S3Storage implements ObjectStorage {
  private client: S3Client
  /** Signs URLs with the public address; same as `client` unless publicEndpoint is set. */
  private signer: S3Client
  private bucket: string

  constructor(options: S3Options) {
    this.bucket = options.bucket
    const make = (endpoint?: string) =>
      new S3Client({
        region: options.region,
        endpoint,
        forcePathStyle: options.forcePathStyle,
        credentials:
          options.accessKeyId && options.secretAccessKey
            ? { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey }
            : undefined,
      })
    this.client = make(options.endpoint)
    this.signer = options.publicEndpoint ? make(options.publicEndpoint) : this.client
  }

  async ping() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }))
      return true
    } catch {
      return false
    }
  }

  async createUploadUrl(
    key: string,
    size: number,
    contentType: string,
    expiresSeconds: number,
  ): Promise<SignedRequest> {
    // Content-Length is signed, so the upload must be exactly the declared size.
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: size,
    })
    const url = await getSignedUrl(this.signer, command, {
      expiresIn: expiresSeconds,
      signableHeaders: new Set(["content-type", "content-length"]),
    })
    return { url, headers: { "Content-Type": contentType } }
  }

  async createDownloadUrl(
    key: string,
    fileName: string,
    contentType: string,
    expiresSeconds: number,
  ) {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: contentDisposition(fileName),
      ResponseContentType: contentType,
      ResponseCacheControl: "private, no-store",
    })
    return getSignedUrl(this.signer, command, { expiresIn: expiresSeconds })
  }

  async head(key: string) {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      )
      return { size: result.ContentLength ?? 0 }
    } catch (error) {
      if ((error as { name?: string }).name === "NotFound") return null
      throw error
    }
  }

  async readRange(key: string, start: number, end: number) {
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=${start}-${end}` }),
    )
    return new Uint8Array(await result.Body!.transformToByteArray())
  }

  async stream(key: string): Promise<Readable> {
    const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }))
    return result.Body as Readable
  }

  async downloadToFile(key: string, target: string) {
    await pipeline(await this.stream(key), createWriteStream(target))
  }

  async uploadFromFile(key: string, source: string, contentType: string) {
    const { size } = await stat(source)
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: createReadStream(source),
        ContentLength: size,
        ContentType: contentType,
      }),
    )
  }

  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }))
  }

  async listOlderThan(prefix: string, before: Date, limit: number) {
    const keys: string[] = []
    let token: string | undefined
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: token,
          MaxKeys: 1000,
        }),
      )
      for (const object of page.Contents ?? []) {
        if (object.Key && object.LastModified && object.LastModified < before) keys.push(object.Key)
        if (keys.length >= limit) return keys
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined
    } while (token)
    return keys
  }
}
