import { useState, useContext, useEffect } from "react";
import { Navigate, useNavigate, useParams, Link, useLocation } from "react-router-dom";
import api from "../api/api.js";
import { AuthContext } from "../context/AuthContext";
import EditProjectForm from "../components/project/EditProjectForm";

function EditProject() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { isAuthenticated, user } = useContext(AuthContext);

    const [project, setProject] = useState(null);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState("");
    const [accessDenied, setAccessDenied] = useState(false);
    const [loadedProjectKey, setLoadedProjectKey] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const projectRequestKey = `${id}:${user?._id || ""}`;

    useEffect(() => {
        let cancelled = false;

        const fetchProject = async () => {
            try {
                setLoading(true);
                setFetchError("");
                setAccessDenied(false);
                setProject(null);

                const res = await api.get(`/projects/${id}/edit`);
                const fetchedProject = res.data.data;
                const projectOwnerId = fetchedProject.businessOwnerId?._id
                    ?? fetchedProject.businessOwnerId;

                if (String(projectOwnerId) !== String(user?._id)) {
                    if (!cancelled) setAccessDenied(true);
                    return;
                }

                if (!cancelled) setProject(fetchedProject);
            } catch (err) {
                if (cancelled) return;

                if (err.response?.status === 403) {
                    setAccessDenied(true);
                } else if (err.response?.status === 404) {
                    setFetchError("Project not found.");
                } else {
                    setFetchError("Failed to load project.");
                }
            } finally {
                if (!cancelled) {
                    setLoadedProjectKey(projectRequestKey);
                    setLoading(false);
                }
            }
        };

        if (isAuthenticated && user?.role === "business") {
            fetchProject();
        }

        return () => {
            cancelled = true;
        };
    }, [id, isAuthenticated, projectRequestKey, user?._id, user?.role]);

    const handleSubmit = async (formValues) => {
        setErrorMsg("");

        const { title, description, budget, deadline, category, status, skillsRequired } = formValues;

        if (!title || !description || !budget || !deadline || !category) {
            return setErrorMsg("All fields are required");
        }
        if (Number(budget) <= 0) {
            return setErrorMsg("Budget must be greater than 0");
        }
        if (skillsRequired.length === 0) {
            return setErrorMsg("Add at least one required skill");
        }

        try {
            setSubmitting(true);
            await api.put(`/projects/${id}`, {
                title,
                description,
                budget: Number(budget),
                deadline,
                category,
                status,
                skillsRequired,
            });

            navigate(`/projects/${id}`, { state: { from: location.state?.from } });
        } catch (err) {
            console.log(err);
            setErrorMsg(err.response?.data?.message || "Failed to update project");
        } finally {
            setSubmitting(false);
        }
    };

    if (accessDenied) {
        return <Navigate to="/my-projects" replace />;
    }

    if (loading || loadedProjectKey !== projectRequestKey) {
        return (
            <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center">
                <p className="font-['IBM_Plex_Mono'] text-sm text-[#6B6459]">
                    Loading project...
                </p>
            </div>
        );
    }

    if (fetchError || !project) {
        return (
            <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center">
                <p className="font-['IBM_Plex_Mono'] text-sm text-[#B3452F]">
                    {fetchError || "Unable to load project."}
                </p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#FAF8F3] font-['IBM_Plex_Sans'] text-[#1B2430] px-4 py-16">
            <div className="max-w-2xl mx-auto">

                <Link
                    to={`/projects/${id}`}
                    state={{ from: location.state?.from }}
                    className="inline-flex items-center gap-2 font-['IBM_Plex_Mono'] text-xs uppercase tracking-widest text-[#0F6B5C] hover:underline mb-6"
                >
                    ← Back to project
                </Link>

                <span className="font-['IBM_Plex_Mono'] text-xs uppercase tracking-widest text-[#0F6B5C]">
                    Editing
                </span>
                <h1 className="font-['Space_Grotesk'] font-bold text-3xl md:text-4xl mt-2 mb-8">
                    Edit Project
                </h1>

                <EditProjectForm
                    initialData={project}
                    onSubmit={handleSubmit}
                    submitting={submitting}
                    errorMsg={errorMsg}
                    cancelTo={`/projects/${id}`}
                />
            </div>
        </div>
    );
}

export default EditProject;