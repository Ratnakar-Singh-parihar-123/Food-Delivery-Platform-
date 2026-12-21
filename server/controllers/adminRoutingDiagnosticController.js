import crypto from "crypto";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { validateCoordinates } from "../utils/geoUtils.js";
import {
  calculateRoadRoute,
  getRoutingRuntimeConfig,
} from "../services/deliveryRouteService.js";

const toGeoPoint = (coordinates, label) => {
  const valid = validateCoordinates(
    coordinates?.latitude,
    coordinates?.longitude,
  );
  if (!valid) {
    throw new ApiError(
      400,
      `${label} must contain valid latitude and longitude values`,
      [],
      "ROUTING_INVALID_REQUEST",
    );
  }
  return {
    type: "Point",
    coordinates: [valid.longitude, valid.latitude],
  };
};

export const diagnoseRouting = asyncHandler(async (req, res) => {
  const requestId = crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader("X-Request-ID", requestId);

  const runtimeConfig = getRoutingRuntimeConfig();
  let route;
  try {
    const origin = toGeoPoint(req.body?.origin, "origin");
    const destination = toGeoPoint(req.body?.destination, "destination");
    route = await calculateRoadRoute({
      origin,
      destination,
      requestId,
    });
  } catch (error) {
    error.diagnostics = {
      provider: runtimeConfig.provider,
      apiKeyPresent: runtimeConfig.apiKeyPresent,
      configurationValid: runtimeConfig.configurationValid,
      apiKeyFingerprint: runtimeConfig.apiKeyFingerprint,
      configurationValidationStatus: runtimeConfig.configurationValid
        ? "valid"
        : "invalid",
      apiKeyEnvironmentVariable: runtimeConfig.apiKeyEnvironmentVariable,
      method: runtimeConfig.method,
      travelMode: runtimeConfig.travelMode,
      routingPreference: runtimeConfig.routingPreference,
      googleResponseStatus:
        error.providerDiagnostics?.providerHttpStatus ?? null,
      googleErrorCode:
        error.providerDiagnostics?.googleErrorCode ||
        error.errorCode ||
        null,
      diagnosticClassification:
        error.providerDiagnostics?.diagnosticClassification || null,
      googleError:
        error.providerDiagnostics?.sanitizedGoogleError || null,
      sanitizedGoogleMessage:
        error.providerDiagnostics?.sanitizedProviderMessage || null,
    };
    throw error;
  }

  res.status(200).json({
    success: true,
    data: {
      status: "available",
      provider: runtimeConfig.provider,
      apiKeyPresent: runtimeConfig.apiKeyPresent,
      configurationValid: runtimeConfig.configurationValid,
      apiKeyFingerprint: runtimeConfig.apiKeyFingerprint,
      configurationValidationStatus: runtimeConfig.configurationValid
        ? "valid"
        : "invalid",
      apiKeyEnvironmentVariable: runtimeConfig.apiKeyEnvironmentVariable,
      method: runtimeConfig.method,
      travelMode: runtimeConfig.travelMode,
      routingPreference: runtimeConfig.routingPreference,
      routePath: runtimeConfig.routePath,
      requestId,
      googleResponseStatus: route.providerHttpStatus,
      googleErrorCode: null,
      distanceMeters: route.distanceMeters,
      distanceKm: route.distanceKm,
      durationSeconds: route.durationSeconds,
      calculatedAt: route.calculatedAt,
    },
  });
});
