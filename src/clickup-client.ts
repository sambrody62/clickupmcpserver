import axios, { AxiosInstance, AxiosError } from 'axios';
import { RateLimiter } from './utils/rate-limiter';

export interface ClickUpConfig {
  apiKey: string;
  baseURL?: string;
}

export interface ClickUpTeam {
  id: string;
  name: string;
  color: string;
  avatar: string | null;
  members: any[];
}

export interface ClickUpSpace {
  id: string;
  name: string;
  private: boolean;
  statuses: any[];
  multiple_assignees: boolean;
  features: any;
}

export interface ClickUpList {
  id: string;
  name: string;
  orderindex: number;
  content: string;
  status: any;
  priority: any;
  assignee: any;
  task_count: number;
  due_date: string | null;
  start_date: string | null;
  folder: any;
  space: any;
  archived: boolean;
  override_statuses: boolean;
  permission_level: string;
}

export interface ClickUpTask {
  id: string;
  custom_id: string | null;
  name: string;
  text_content: string;
  description: string;
  status: any;
  orderindex: string;
  date_created: string;
  date_updated: string;
  date_closed: string | null;
  archived: boolean;
  creator: any;
  assignees: any[];
  watchers: any[];
  checklists: any[];
  tags: any[];
  parent: string | null;
  priority: any;
  due_date: string | null;
  start_date: string | null;
  points: number | null;
  time_estimate: number | null;
  custom_fields: any[];
  dependencies: any[];
  linked_tasks: any[];
  team_id: string;
  url: string;
  permission_level: string;
  list: any;
  project: any;
  folder: any;
  space: any;
}

export class ClickUpClient {
  private axiosInstance: AxiosInstance;
  private rateLimiter: RateLimiter;

  constructor(config: ClickUpConfig) {
    this.axiosInstance = axios.create({
      baseURL: config.baseURL || 'https://api.clickup.com/api/v2',
      headers: {
        'Authorization': config.apiKey,
        'Content-Type': 'application/json'
      }
    });

    // Initialize rate limiter (100 requests per minute for ClickUp API)
    this.rateLimiter = new RateLimiter(100, 60000);

    // Add request interceptor for rate limiting
    this.axiosInstance.interceptors.request.use(
      async (config) => {
        await this.rateLimiter.acquire();
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Add response interceptor for error handling
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response) {
          const status = error.response.status;
          const message = (error.response.data as any)?.err || error.message;
          
          if (status === 401) {
            throw new Error(`Authentication failed: ${message}`);
          } else if (status === 403) {
            throw new Error(`Access denied: ${message}`);
          } else if (status === 404) {
            throw new Error(`Resource not found: ${message}`);
          } else if (status === 429) {
            throw new Error(`Rate limit exceeded: ${message}`);
          } else {
            throw new Error(`ClickUp API error (${status}): ${message}`);
          }
        }
        throw error;
      }
    );
  }

  // Team/Workspace Operations
  async getTeams(): Promise<ClickUpTeam[]> {
    const response = await this.axiosInstance.get('/team');
    return response.data.teams;
  }

  async getTeam(teamId: string): Promise<ClickUpTeam> {
    const response = await this.axiosInstance.get(`/team/${teamId}`);
    return response.data.team;
  }

  // Space Operations
  async getSpaces(teamId: string): Promise<ClickUpSpace[]> {
    const response = await this.axiosInstance.get(`/team/${teamId}/space`);
    return response.data.spaces;
  }

  async getSpace(spaceId: string): Promise<ClickUpSpace> {
    const response = await this.axiosInstance.get(`/space/${spaceId}`);
    return response.data;
  }

  async createSpace(teamId: string, name: string, options?: any): Promise<ClickUpSpace> {
    const response = await this.axiosInstance.post(`/team/${teamId}/space`, {
      name,
      ...options
    });
    return response.data;
  }

  // Folder Operations
  async getFolders(spaceId: string): Promise<any[]> {
    const response = await this.axiosInstance.get(`/space/${spaceId}/folder`);
    return response.data.folders;
  }

  async createFolder(spaceId: string, name: string): Promise<any> {
    const response = await this.axiosInstance.post(`/space/${spaceId}/folder`, {
      name
    });
    return response.data;
  }

  // List Operations
  async getLists(folderId: string): Promise<ClickUpList[]> {
    const response = await this.axiosInstance.get(`/folder/${folderId}/list`);
    return response.data.lists;
  }

  async getFolderlessLists(spaceId: string): Promise<ClickUpList[]> {
    const response = await this.axiosInstance.get(`/space/${spaceId}/list`);
    return response.data.lists;
  }

  async getList(listId: string): Promise<ClickUpList> {
    const response = await this.axiosInstance.get(`/list/${listId}`);
    return response.data;
  }

  async createList(folderId: string, name: string, options?: any): Promise<ClickUpList> {
    const response = await this.axiosInstance.post(`/folder/${folderId}/list`, {
      name,
      ...options
    });
    return response.data;
  }

  async createFolderlessList(spaceId: string, name: string, options?: any): Promise<ClickUpList> {
    const response = await this.axiosInstance.post(`/space/${spaceId}/list`, {
      name,
      ...options
    });
    return response.data;
  }

  // Task Operations
  async getTasks(listId: string, options?: any): Promise<ClickUpTask[]> {
    const response = await this.axiosInstance.get(`/list/${listId}/task`, {
      params: options
    });
    return response.data.tasks;
  }

  async getTask(taskId: string): Promise<ClickUpTask> {
    const response = await this.axiosInstance.get(`/task/${taskId}`);
    return response.data;
  }

  async createTask(listId: string, taskData: any): Promise<ClickUpTask> {
    const response = await this.axiosInstance.post(`/list/${listId}/task`, taskData);
    return response.data;
  }

  async updateTask(taskId: string, updates: any): Promise<ClickUpTask> {
    const response = await this.axiosInstance.put(`/task/${taskId}`, updates);
    return response.data;
  }

  async deleteTask(taskId: string): Promise<void> {
    await this.axiosInstance.delete(`/task/${taskId}`);
  }

  // Comment Operations
  async getComments(taskId: string): Promise<any[]> {
    const response = await this.axiosInstance.get(`/task/${taskId}/comment`);
    return response.data.comments;
  }

  async createComment(taskId: string, commentText: string, options?: any): Promise<any> {
    const response = await this.axiosInstance.post(`/task/${taskId}/comment`, {
      comment_text: commentText,
      ...options
    });
    return response.data;
  }

  // Member Operations
  async getMembers(teamId: string): Promise<any[]> {
    const response = await this.axiosInstance.get(`/team/${teamId}/member`);
    return response.data.members;
  }

  // Time Tracking Operations
  async getTimeEntries(teamId: string, options?: any): Promise<any[]> {
    const response = await this.axiosInstance.get(`/team/${teamId}/time_entries`, {
      params: options
    });
    return response.data.data;
  }

  async createTimeEntry(teamId: string, timeData: any): Promise<any> {
    const response = await this.axiosInstance.post(`/team/${teamId}/time_entries`, timeData);
    return response.data.data;
  }

  // Goal Operations
  async getGoals(teamId: string): Promise<any[]> {
    const response = await this.axiosInstance.get(`/team/${teamId}/goal`);
    return response.data.goals;
  }

  async createGoal(teamId: string, goalData: any): Promise<any> {
    const response = await this.axiosInstance.post(`/team/${teamId}/goal`, goalData);
    return response.data.goal;
  }

  // Custom Fields Operations
  async getCustomFields(listId: string): Promise<any[]> {
    const response = await this.axiosInstance.get(`/list/${listId}/field`);
    return response.data.fields;
  }

  // Webhook Operations
  async createWebhook(teamId: string, endpoint: string, events: string[]): Promise<any> {
    const response = await this.axiosInstance.post(`/team/${teamId}/webhook`, {
      endpoint,
      events
    });
    return response.data.webhook;
  }

  async getWebhooks(teamId: string): Promise<any[]> {
    const response = await this.axiosInstance.get(`/team/${teamId}/webhook`);
    return response.data.webhooks;
  }

  async deleteWebhook(webhookId: string): Promise<void> {
    await this.axiosInstance.delete(`/webhook/${webhookId}`);
  }
}