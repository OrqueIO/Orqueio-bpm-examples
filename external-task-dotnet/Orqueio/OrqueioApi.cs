/*
 * Copyright Camunda Services GmbH and/or licensed to Camunda Services GmbH
 * under one or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information regarding copyright
 * ownership. Camunda licenses this file to you under the Apache License,
 * Version 2.0; you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace OrqueioExternalTask.Orqueio;

/// <summary>Thin wrapper around the OrqueIO REST API (Basic authentication): deploy, start a process, read the history.</summary>
public class OrqueioApi(HttpClient http)
{
    /// <summary>Applies the base address and the Basic authentication header to an HttpClient.</summary>
    public static void Configure(HttpClient client, OrqueioOptions options)
    {
        client.BaseAddress = new Uri(options.BaseUrl);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{options.User}:{options.Password}")));
    }

    /// <summary>Deploys a BPMN file. Nothing happens if the file did not change.</summary>
    public async Task DeployAsync(string path)
    {
        using var form = new MultipartFormDataContent
        {
            { new StringContent(Path.GetFileName(path)), "deployment-name" },
            { new StringContent("true"), "deploy-changed-only" },
            { new ByteArrayContent(await File.ReadAllBytesAsync(path)), "data", Path.GetFileName(path) },
        };
        (await http.PostAsync("deployment/create", form)).EnsureSuccessStatusCode();
    }

    public async Task<string> StartProcessAsync(string processKey, double amount)
    {
        // The type is explicit: without it, a whole number is stored as Integer.
        var body = new { variables = new { amount = new { value = amount, type = "Double" } } };
        var response = await http.PostAsJsonAsync($"process-definition/key/{processKey}/start", body);
        response.EnsureSuccessStatusCode();
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("id").GetString()!;
    }

    public async Task<JsonElement> GetStateAsync(string processInstanceId)
    {
        // The id comes from the URL of a request: it is escaped so that it stays one path segment or one query value.
        var id = Uri.EscapeDataString(processInstanceId);
        var instance = await http.GetFromJsonAsync<JsonElement>($"history/process-instance/{id}");
        var variables = await http.GetFromJsonAsync<JsonElement[]>($"history/variable-instance?processInstanceId={id}");
        return JsonSerializer.SerializeToElement(new
        {
            processInstanceId,
            state = instance.GetProperty("state").GetString(),
            variables = variables!.ToDictionary(v => v.GetProperty("name").GetString()!, v => v.GetProperty("value")),
        });
    }
}
