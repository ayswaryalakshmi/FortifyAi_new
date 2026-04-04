import { createClient, type RedisClientType } from "redis";

type GlobalRedisState = {
	redis?: RedisClientType;
	redisConnectPromise?: Promise<RedisClientType | null>;
	redisDisabledUntil?: number;
	redisErrorLogged?: boolean;
};

const globalRedisState = globalThis as typeof globalThis & GlobalRedisState;

const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379";
const REDIS_RETRY_COOLDOWN_MS = 30_000;

export const redis =
	globalRedisState.redis ||
	createClient({
		url: redisUrl,
		socket: {
			connectTimeout: 1000,
			reconnectStrategy: () => false,
		},
	});

if (!globalRedisState.redis) {
	globalRedisState.redis = redis;
	redis.on("error", (error) => {
		const code =
			typeof error === "object" && error !== null && "code" in error
				? String(error.code)
				: "UNKNOWN";

		if (!globalRedisState.redisErrorLogged) {
			if (code === "ECONNREFUSED") {
				console.warn(
					`[REDIS_UNAVAILABLE] Could not connect to ${redisUrl}. Falling back to in-memory cache for now.`,
				);
			} else {
				console.warn("[REDIS_ERROR]", error);
			}
			globalRedisState.redisErrorLogged = true;
		}
	});
}

export async function getRedisClient(): Promise<RedisClientType | null> {
	if (redis.isOpen) {
		globalRedisState.redisDisabledUntil = undefined;
		globalRedisState.redisErrorLogged = false;
		return redis;
	}

	if (
		globalRedisState.redisDisabledUntil &&
		Date.now() < globalRedisState.redisDisabledUntil
	) {
		return null;
	}

	if (!globalRedisState.redisConnectPromise) {
		globalRedisState.redisConnectPromise = redis
			.connect()
			.then(() => {
				globalRedisState.redisDisabledUntil = undefined;
				globalRedisState.redisErrorLogged = false;
				return redis;
			})
			.catch(() => {
				globalRedisState.redisDisabledUntil =
					Date.now() + REDIS_RETRY_COOLDOWN_MS;
				return null;
			})
			.finally(() => {
				globalRedisState.redisConnectPromise = undefined;
			});
	}

	return globalRedisState.redisConnectPromise;
}
