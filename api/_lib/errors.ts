export class AppError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class ConfigurationError extends Error {
  constructor() {
    super("A required server setting is missing or invalid.");
    this.name = "ConfigurationError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message, 400, "invalid_input", fieldErrors);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends AppError {
  constructor() {
    super("This exchange is no longer available.", 404, "not_found");
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, "conflict");
    this.name = "ConflictError";
  }
}

export class LimitError extends AppError {
  constructor(message: string) {
    super(message, 429, "limit_reached");
    this.name = "LimitError";
  }
}

export class DataIntegrityError extends AppError {
  constructor() {
    super("This exchange could not be loaded safely.", 500, "data_integrity");
    this.name = "DataIntegrityError";
  }
}
