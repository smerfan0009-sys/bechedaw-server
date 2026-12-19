export interface ImgBBImageResponse {
  url: string;
  displayUrl: string;
  deleteUrl: string;
  width: number;
  height: number;
  size: number;
}

export interface ImgBBApiRawResponse {
  success: boolean;
  status: number;
  data?: {
    url: string;
    display_url: string;
    delete_url: string;
    width: string;
    height: string;
    size: string;
  };
  error?: {
    message: string;
    code: number;
  };
}
