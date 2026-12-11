declare module "pg" {
  export interface QueryResultRow {
    [column: string]: any;
  }

  export interface QueryResult<R extends QueryResultRow = any> {
    command: string;
    rowCount: number | null;
    oid: number;
    rows: R[];
    fields: Array<{ name: string; dataTypeID: number }>;
  }

  export interface QueryConfig<I extends any[] = any[]> {
    name?: string;
    text: string;
    values?: I;
  }

  export interface PoolConfig {
    connectionString?: string;
    host?: string;
    port?: number;
    user?: string;
    password?: string;
    database?: string;
    max?: number;
    min?: number;
    idleTimeoutMillis?: number;
    connectionTimeoutMillis?: number;
    ssl?: boolean | { rejectUnauthorized?: boolean; ca?: string; cert?: string; key?: string };
    application_name?: string;
  }

  export interface PoolClient {
    query<R extends QueryResultRow = any, I extends any[] = any[]>(
      queryTextOrConfig: string | QueryConfig<I>,
      values?: I,
    ): Promise<QueryResult<R>>;
    release(err?: Error | boolean): void;
    on(event: string, listener: (...args: any[]) => void): this;
  }

  export class Pool {
    constructor(config?: PoolConfig);
    totalCount: number;
    idleCount: number;
    waitingCount: number;
    connect(): Promise<PoolClient>;
    query<R extends QueryResultRow = any, I extends any[] = any[]>(
      queryTextOrConfig: string | QueryConfig<I>,
      values?: I,
    ): Promise<QueryResult<R>>;
    end(): Promise<void>;
    on(event: "error", listener: (err: Error, client: PoolClient) => void): this;
    on(event: "connect" | "acquire" | "remove" | "release", listener: (...args: any[]) => void): this;
  }

  export class Client {
    constructor(config?: PoolConfig | string);
    connect(): Promise<void>;
    query<R extends QueryResultRow = any, I extends any[] = any[]>(
      queryTextOrConfig: string | QueryConfig<I>,
      values?: I,
    ): Promise<QueryResult<R>>;
    end(): Promise<void>;
    on(event: string, listener: (...args: any[]) => void): this;
  }
}
